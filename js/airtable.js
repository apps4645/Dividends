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
const merke = () => {
  try {
    localStorage.setItem(LS, JSON.stringify({ K, E, TOKEN, DATEN, OFFEN, TZEIT }));
    speicher = '';
  } catch (e) {
    speicher = 'Das Speichern hat nicht geklappt. Deine Eingabe gilt nur, bis du die App schließt.';
  }
};
let meldung = '';
const AT = `https://api.airtable.com/v0/${BASIS}/`,
  TR = 'Transaktionen';
async function at(pfad, o = {}) {
  const a = await fetch(AT + pfad, {
    ...o,
    headers: { Authorization: 'Bearer ' + TOKEN, ...(o.body ? { 'Content-Type': 'application/json' } : {}) },
    cache: 'no-store',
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
    for (const i of ids)
      try {
        await at(T + i, { method: 'DELETE' });
      } catch (e) {
        if (e.status !== 404 && !(e.status === 403 && (await weg(i)))) throw e;
      }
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
const weg = async (i) => !(await saetze(TR)).some((x) => x.id === i);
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
const FORM = 5;
const veraltet = () => DATEN?.form !== FORM || new Date(DATEN.zeit).toDateString() !== new Date().toDateString();
// Aktien, Dividenden, Wechselkurse und Indizes gleichzeitig. Airtable erlaubt fünf Abfragen je Sekunde, das bleibt darunter.
async function ladeStamm() {
  const [aktien, div, fx, vgl] = await Promise.all([
    ...['Aktien', 'Dividenden', 'Wechselkurse'].map(tabelle),
    // ohne diese Tabelle fehlt nur der Vergleich mit den Indizes
    tabelle('Vergleich').catch(() => DATEN?.vgl || []),
  ]);
  // erst danach, sonst wären es zu viele Abfragen auf einmal. Ohne diese Tabelle fehlen nur die News.
  const news = await tabelle('News').catch(() => DATEN?.news || []);
  uebernimm({ aktien, div, fx, vgl, news, zeit: Date.now(), form: FORM });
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
    if (voll || veraltet()) await ladeStamm();
    while (OFFEN.length) {
      const o = OFFEN[0],
        rid = await senden(o);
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
      await ladeStamm();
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
    meldung = '';
    merke();
  } catch (e) {
    meldung =
      e instanceof TypeError
        ? DATEN
          ? 'Keine Verbindung. Du siehst den letzten Stand.'
          : 'Keine Verbindung zu Airtable.'
        : e.message;
  }
  laden = 0;
  if (S.tab === 'wert' && !ids().includes(S.wert)) S.tab = 'depot';
  zeig();
}
const holen = () => abgleich(true);
function verbinden() {
  const d = lies();
  if (Array.isArray(d.K)) K = d.K;
  if (Array.isArray(d.OFFEN)) OFFEN = d.OFFEN;
  TZEIT = d.TZEIT || 0;
  E = { ...E, ...d.E };
  TOKEN = d.TOKEN || '';
  if (d.DATEN)
    try {
      uebernimm(d.DATEN);
    } catch (e) {}
  bereit = true;
  zeig();
  navigator.storage?.persist?.().catch(() => {});
  // Käufe höchstens alle 30 Minuten, Kurse und Dividenden einmal am Tag: so reicht das kostenlose Airtable-Kontingent
  const pruef = () => {
    if (datumHeute() !== heute && !$('#d').open) return location.reload();
    if (TOKEN && (OFFEN.length || veraltet() || Date.now() - TZEIT > 18e5)) abgleich();
  };
  pruef();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) pruef();
  });
  addEventListener('online', pruef);
}
