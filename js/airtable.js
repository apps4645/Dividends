'use strict';
// Speichern auf dem Gerät und Abgleich mit Airtable.

// ---- Speichern ----
const lies = () => {
  try {
    return JSON.parse(localStorage.getItem(LS)) || {};
  } catch (e) {
    return {};
  }
};
// Die Daten aus Airtable, wie sie gerade auf dem Gerät liegen. Sie sind groß und werden nur neu geschrieben, wenn sie sich geändert haben.
let abgelegt = null;
const merke = () => {
  if (GELEERT) return;
  try {
    // zuerst die Eingaben, die gibt es womöglich nur hier
    localStorage.setItem(LS, JSON.stringify({ K, E, TOKEN, OFFEN, TZEIT, VERLOREN, PLAN, SZ }));
    speicher = '';
  } catch (e) {
    speicher = 'Das Speichern hat nicht geklappt. Deine Eingabe gilt nur, bis du die App schließt.';
    return;
  }
  if (DATEN === abgelegt) return;
  try {
    localStorage.setItem(LSD, JSON.stringify(DATEN));
    abgelegt = DATEN;
  } catch (e) {
    speicher = 'Deine Eingaben sind gespeichert, aber für Kurse und Dividenden reicht der Platz auf dem Gerät nicht.';
  }
};
// Bis Version 2.55 lagen die Daten beim Rest (alt), merke() trennt sie beim nächsten Speichern
function datenLesen(alt) {
  try {
    const neu = JSON.parse(localStorage.getItem(LSD));
    if (neu || alt) uebernimm(neu || alt);
    if (neu) abgelegt = DATEN;
  } catch (e) {}
}
let meldung = '';
const AT = `https://api.airtable.com/v0/${BASIS}/`,
  TR = 'Transaktionen';
async function at(pfad, o = {}) {
  const a = await fetch(AT + pfad, {
    ...o,
    headers: { Authorization: 'Bearer ' + TOKEN, ...(o.body ? { 'Content-Type': 'application/json' } : {}) },
    cache: 'no-store',
    // ohne Grenze hielte eine hängende Abfrage jeden weiteren Abgleich auf
    signal: AbortSignal.timeout(30000),
  });
  if (!a.ok) {
    const e = Error(
      a.status === 401
        ? 'Airtable kennt den Schlüssel nicht. Bitte prüfe ihn.'
        : a.status === 403 || a.status === 404
          ? o.method
            ? 'Der Schlüssel darf in dieser Base nicht schreiben. Bitte prüfe seine Rechte in Airtable.'
            : 'Der Schlüssel darf diese Base nicht lesen. Bitte prüfe die Freigabe in Airtable.'
          : a.status === 429
            ? 'Airtable bremst gerade. Bitte später noch einmal versuchen.'
            : 'Airtable meldet Fehler ' + a.status + '.',
    );
    e.status = a.status;
    throw e;
  }
  return a.json();
}
// keine Verbindung oder keine Antwort
const ohneNetz = (e) => e instanceof TypeError || e.name === 'TimeoutError';
async function saetze(n) {
  const l = [];
  let off = '';
  do {
    const d = await at(encodeURIComponent(n) + '?pageSize=100' + (off ? '&offset=' + encodeURIComponent(off) : ''));
    l.push(...d.records);
    off = d.offset || '';
  } while (off);
  return l;
}
const tabelle = async (n) => (await saetze(n)).map((x) => x.fields);
const idZuName = (n) =>
  Object.keys(WERTE).find(
    (i) =>
      WERTE[i].n.trim().toLowerCase() ===
      String(n || '')
        .trim()
        .toLowerCase(),
  );
// Airtable-Zeile -> Kauf in der App. Zeilen ohne App-ID (von Hand oder von Claude eingetragen) behalten ihre Airtable-ID.
function ausZeile(z) {
  const f = z.fields,
    s = +f['Stückzahl'],
    n = String(f.Aktie || '').trim();
  if (!(s > 0) || !istTag(f.Datum) || !(n || f.ISIN)) return null;
  const k = {
    id: f['App-ID'] || z.id,
    rid: z.id,
    s,
    k: +f['Kurs in Euro'] || 0,
    g: +f['Gebühr in Euro'] || 0,
    d: f.Datum,
    art: f.Art === 'Verkauf' ? 'v' : 'k',
  };
  if (f['Datum angenommen']) k.an = 1;
  const w = WERTE[f.ISIN] ? f.ISIN : idZuName(n);
  if (w) return { ...k, w };
  try {
    const e = JSON.parse(f['App-Daten']);
    if (e && e.dps > 0)
      return {
        ...k,
        w: 'n:' + n.toLowerCase(),
        name: n,
        dps: +e.dps,
        kurs: +e.kurs || 0,
        mon: (e.mon || []).filter((m) => m >= 1 && m <= 12),
      };
  } catch (e) {}
  return { ...k, w: f.ISIN || 'n:' + n.toLowerCase() };
}
const zuZeile = (k) => ({
  Aktie: k.name || WERTE[k.w]?.n || k.w,
  ISIN: WERTE[k.w] ? k.w : '',
  Art: k.art === 'v' ? 'Verkauf' : 'Kauf',
  Datum: k.d,
  Stückzahl: k.s,
  'Kurs in Euro': k.k > 0 ? k.k : null,
  'Gebühr in Euro': k.g > 0 ? k.g : null,
  'Datum angenommen': !!k.an,
  'App-Daten': k.name ? JSON.stringify({ dps: k.dps, kurs: k.kurs, mon: k.mon }) : '',
});
// Jede Änderung kommt erst in die Warteschlange und bleibt dort, bis Airtable sie bestätigt hat.
function vormerken(op, k) {
  OFFEN = OFFEN.filter((o) => o.k.id !== k.id);
  OFFEN.push({ op, k: { ...k }, nr: Date.now() + Math.random() });
  merke();
  abgleich();
}
async function senden(o) {
  const k = o.k,
    T = TR + '/';
  if (o.op === 'del') {
    let ids = k.rid
      ? [k.rid]
      : (
          await at(TR + '?filterByFormula=' + encodeURIComponent(`{App-ID}='${String(k.id).replace(/[^\w-]/g, '')}'`))
        ).records.map((x) => x.id);
    for (const i of ids) await loeschen(TR, i);
    return null;
  }
  if (k.rid) return (await at(T + k.rid, { method: 'PATCH', body: JSON.stringify({ fields: zuZeile(k) }) })).id;
  // Upsert über die App-ID: geht die Antwort verloren, entsteht beim zweiten Versuch keine doppelte Zeile
  return (
    await at(TR, {
      method: 'PATCH',
      body: JSON.stringify({
        performUpsert: { fieldsToMergeOn: ['App-ID'] },
        records: [{ fields: { ...zuZeile(k), 'App-ID': k.id } }],
      }),
    })
  ).records[0].id;
}
const weg = async (t, i) => !(await saetze(t)).some((x) => x.id === i);
// Löscht eine Zeile. Ist sie auf einem anderen Gerät schon gelöscht, ist das auch gut.
async function loeschen(t, i) {
  try {
    await at(`${t}/${i}`, { method: 'DELETE' });
  } catch (e) {
    if (e.status !== 404 && !(e.status === 403 && (await weg(t, i)))) throw e;
  }
}
// Liegt der Fehler am Eintrag selbst und nicht an Verbindung, Schlüssel oder Kontingent? Dann darf er die späteren Änderungen nicht aufhalten.
// 'weg': Die Zeile wurde in Airtable gelöscht, zum Beispiel auf einem anderen Gerät, die Änderung kann nie ankommen.
// 'nein': Airtable lehnt die Angaben ab. Der Eintrag bleibt in der Schlange, bis er geändert oder gelöscht wird. '': alles andere, dann wartet die ganze Schlange.
async function hindernis(o, e) {
  if (o.op === 'set' && o.k.rid && [403, 404, 422].includes(e.status) && (await weg(TR, o.k.rid))) return 'weg';
  return e.status === 422 ? 'nein' : '';
}
const nenne = (k) =>
  `${k.art === 'v' ? 'Der Verkauf' : 'Der Kauf'} vom ${dat(k.d, 1)} (${k.name || WERTE[k.w]?.n || k.w})`;
// Abgelehnte Einträge versucht die App nur einmal pro Stunde wieder, damit sie das Kontingent nicht aufzehren
const ruht = (o) => Date.now() - o.nein < 36e5;
let lauf = null,
  nochmal = 0;
function abgleich(voll) {
  if (voll) nochmal = 2;
  else nochmal = Math.max(nochmal, 1);
  if (!lauf)
    lauf = (async () => {
      while (nochmal) {
        const v = nochmal === 2;
        nochmal = 0;
        await einmal(v);
      }
    })().finally(() => {
      lauf = null;
    });
  return lauf;
}
// Hochzählen, wenn eine neue App-Version andere Felder aus Airtable braucht. Dann lädt sie gleich nach dem Update neu.
const FORM = 12;
const veraltet = () => DATEN?.form !== FORM || new Date(DATEN.zeit).toDateString() !== new Date().toDateString();
// Dividenden ändern sich selten und kosten vier der zehn Abfragen eines Tages. Sie kommen deshalb nur einmal pro Woche neu, mit „Daten aktualisieren“ sofort.
const WOCHE = 7 * 864e5;
const divAlt = () => !DATEN?.div?.length || DATEN.form !== FORM || !(Date.now() - DATEN.divZeit < WOCHE);
// Aktien, Dividenden, Wechselkurse und Indizes gleichzeitig. Airtable erlaubt fünf Abfragen je Sekunde, das bleibt darunter.
async function ladeStamm(alles) {
  let neu = alles || divAlt(),
    [aktien, div, fx, vgl] = await Promise.all([
      tabelle('Aktien'),
      neu ? tabelle('Dividenden') : DATEN.div,
      tabelle('Wechselkurse'),
      // ohne diese Tabelle fehlt nur der Vergleich mit den Indizes
      tabelle('Vergleich').catch(() => DATEN?.vgl || []),
    ]);
  // eine neue Aktie bringt ihre Dividenden mit, auf die soll niemand eine Woche warten
  if (!neu && aktien.some((a) => a.ISIN && !DATEN.aktien.some((b) => b.ISIN === a.ISIN))) {
    div = await tabelle('Dividenden');
    neu = true;
  }
  // erst danach, sonst wären es zu viele Abfragen auf einmal. Ohne diese Tabelle fehlen nur die News.
  const news = await tabelle('News').catch(() => DATEN?.news || []);
  // Suchbegriffe für neue Aktien, die Kennung der Zeile braucht es zum Löschen
  const such = await saetze('Merkliste').then(
    (l) => l.filter((x) => x.fields.Suchbegriff).map((x) => ({ ...x.fields, rid: x.id })),
    () => DATEN?.such || [],
  );
  uebernimm({
    aktien,
    div,
    fx,
    vgl,
    news,
    such,
    zeit: Date.now(),
    divZeit: neu ? Date.now() : DATEN.divZeit,
    form: FORM,
  });
}
async function einmal(voll) {
  if (!TOKEN) return;
  laden = 1;
  if (!DATEN || voll) {
    meldung = 'Daten werden geladen.';
    zeig();
  }
  try {
    // Kurse kommen einmal am Tag, spät abends
    if (voll || veraltet()) await ladeStamm(voll);
    const abgelehnt = [];
    for (const o of [...OFFEN]) {
      // inzwischen auf dem Gerät ersetzt: die neuere Fassung kommt in der nächsten Runde
      if (!OFFEN.some((x) => x.nr === o.nr)) continue;
      if (!voll && ruht(o)) {
        abgelehnt.push(nenne(o.k));
        continue;
      }
      let rid = null;
      try {
        rid = await senden(o);
      } catch (e) {
        const art = await hindernis(o, e);
        if (!art) throw e;
        if (art === 'nein') {
          abgelehnt.push(nenne(o.k));
          OFFEN = OFFEN.map((x) => (x.nr === o.nr ? { ...x, nein: Date.now() } : x));
          merke();
          continue;
        }
        VERLOREN = [
          ...VERLOREN,
          `${nenne(o.k)} wurde in Airtable inzwischen gelöscht. Deine Änderung daran ist deshalb nicht gespeichert.`,
        ].slice(-5);
      }
      OFFEN = OFFEN.filter((x) => x.nr !== o.nr);
      if (rid) {
        K = K.map((k) => (k.id === o.k.id ? { ...k, rid } : k));
        OFFEN = OFFEN.map((x) => (x.k.id === o.k.id ? { ...x, k: { ...x.k, rid } } : x));
      }
      merke();
    }
    let z = await saetze(TR),
      l = z.map(ausZeile).filter(Boolean);
    // neue Aktie in Airtable, die dieses Gerät noch nicht kennt
    if (!voll && l.some((k) => !WERTE[k.w] && !k.name) && Date.now() - DATEN.zeit > 6e5) {
      await ladeStamm(true);
      l = z.map(ausZeile).filter(Boolean);
    }
    UNLESBAR =
      z.filter((x) => Object.keys(x.fields).some((f) => f !== 'Art' && f !== 'Datum angenommen')).length - l.length;
    // was inzwischen auf dem Gerät geändert wurde, geht vor
    for (const o of OFFEN) {
      l = l.filter((k) => k.id !== o.k.id);
      if (o.op === 'set') l.push(o.k);
    }
    K = l;
    TZEIT = Date.now();
    meldung = abgelehnt.length
      ? `${abgelehnt.join(', ')}: Airtable lehnt die Angaben ab. Öffne den Eintrag und prüfe ihn, oder lösche ihn. Alles andere ist gespeichert.`
      : '';
    merke();
  } catch (e) {
    meldung = ohneNetz(e)
      ? DATEN
        ? 'Keine Verbindung. Du siehst den letzten Stand.'
        : 'Keine Verbindung zu Airtable.'
      : e.message;
  }
  laden = 0;
  if (['wert', 'bericht'].includes(S.tab) && ![...ids(), ...gemerkt()].includes(S.wert)) S.tab = 'depot';
  zeig();
}
const holen = () => abgleich(true);
function verbinden() {
  const d = lies();
  if (Array.isArray(d.K)) K = d.K;
  if (Array.isArray(d.OFFEN)) OFFEN = d.OFFEN;
  if (Array.isArray(d.VERLOREN)) VERLOREN = d.VERLOREN.map(String);
  planLaden(d.PLAN);
  szLesen(d.SZ);
  TZEIT = d.TZEIT || 0;
  E = { ...E, ...d.E };
  TOKEN = d.TOKEN || '';
  datenLesen(d.DATEN);
  bereit = true;
  zeig();
  navigator.storage?.persist?.().catch(() => {});
  // Käufe höchstens alle 30 Minuten, Kurse einmal am Tag, Dividenden einmal pro Woche: so reicht das kostenlose Airtable-Kontingent
  const pruef = () => {
    if (datumHeute() !== heute && !$('#d').open) return location.reload();
    if (TOKEN && (OFFEN.some((o) => !ruht(o)) || veraltet() || Date.now() - TZEIT > 18e5)) abgleich();
  };
  pruef();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) pruef();
  });
  addEventListener('online', pruef);
}
