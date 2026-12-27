'use strict';
// Neue Aktien: Suchbegriffe an die Airtable-Tabelle „Merkliste“ schicken und die gefundenen Aktien vergleichen.
// Ihre Daten stehen wie die der eigenen Aktien in „Aktien“ und „Dividenden“. Nach dem ersten Kauf wandern sie von selbst ins Depot.

const ML = 'Merkliste';
const suchen = () => DATEN?.such || [];
const isins = (z) => String(z.ISIN || '').match(/\b[A-Z]{2}[A-Z\d]{9}\d\b/g) || [];
const imBuch = (id) => K.some((k) => k.w === id);
// Gefundene Aktien, zu denen es noch keinen Kauf gibt
const gemerkt = () => [...new Set(suchen().flatMap(isins))].filter((id) => WERTE[id] && !imBuch(id));
// Zahlungen für eine einzelne Aktie, v ist der Betrag nach dem Schalter Brutto/Netto.
// Netto ohne Pauschbetrag, denn den verbrauchen meist schon die Dividenden aus dem Depot.
const merkZahlungen = (id) =>
  versteuern(
    termine(id).map((t) => ({ ...t, id, brutto: t.dps })),
    true,
  );
const merkSteuer = () => (S.netto ? ' Netto ist ohne deinen Pauschbetrag gerechnet.' : '');
// Kennzahlen je Aktie am heutigen Kurs
function merkWerte(id) {
  const w = WERTE[id],
    nj = naechstesJahr(),
    Z = merkZahlungen(id),
    ren = (j) => (w.kurs > 0 ? sum(imJahr(Z, j)) / w.kurs : null);
  return {
    id,
    w,
    nj,
    Z,
    ren: ren(DIESES),
    renNj: ren(nj),
    kgv: w.gw && w.kurs > 0 ? w.kurs / w.gw : null,
    aus: w.gw ? dpsJahr(id, nj) / w.gw : null,
  };
}
const oder = (v, f) => (v == null ? 'offen' : f(v));
const depotWahl = () =>
  wahl(
    'tab',
    'Bereich',
    S.tab,
    [
      ['depot', 'Mein Depot'],
      ['suche', 'Neue Aktien'],
    ],
    'margin-bottom:18px',
  );

// ---- Übersicht ----
const SORT = {
  ren: ['Rendite', (a, b) => (b.ren ?? -1) - (a.ren ?? -1)],
  kgv: ['KGV', (a, b) => (a.kgv ?? 1e9) - (b.kgv ?? 1e9)],
  name: ['Name', (a, b) => a.w.n.localeCompare(b.w.n)],
};
const merkKachel = (p) =>
  `<button data-a="wert" data-v="${esc(p.id)}" style="background:${farbe(p.id)}"><b>${esc(p.w.n)}</b><span><strong>${oder(p.ren, PZ)}</strong>${p.nj > DIESES ? `${p.nj} geschätzt ${oder(p.renNj, PZ)}<br>` : ''}Kurs ${p.w.kurs > 0 ? eur(p.w.kurs) : 'fehlt'}<br>KGV ${oder(p.kgv, (v) => de(v, 1))}</span></button>`;
// Ein Suchbegriff, der noch läuft, nichts ergab oder nur Aktien fand, die schon im Depot waren
function begriffZeile(z) {
  const da = isins(z).filter(imBuch),
    text =
      z.Status === 'nicht gefunden'
        ? 'nicht gefunden'
        : !z.Status || z.Status === 'offen'
          ? 'wartet auf die Suche'
          : da.length
            ? `schon bei dir: ${da.map((id) => esc(holeWert(id)?.n || id)).join(', ')}`
            : 'gefunden, Daten fehlen noch';
  return `<div class="zeile"><span>${esc(z.Suchbegriff || 'Ohne Namen')}<br><span class="mu">${text}${z.Antwort ? `. ${esc(z.Antwort)}` : ''}</span></span><button class="b" data-a="sweg" data-v="${esc(z.rid)}" aria-label="${esc(z.Suchbegriff)} entfernen">Entfernen</button></div>`;
}
V.suche = () => {
  const P = gemerkt()
      .map(merkWerte)
      .sort((SORT[S.sort] || SORT.ren)[1]),
    sichtbar = new Set(P.map((p) => p.id)),
    rest = suchen().filter((z) => !isins(z).some((id) => sichtbar.has(id)));
  return `<section class="ganz">${depotWahl()}<h1>Neue Aktien</h1><form id="sf"><label class="f">Firma, ISIN oder Thema<input id="sb" autocomplete="off" enterkeyhint="search" maxlength="120" value="${esc(S.such || '')}"></label><button class="b v" ${S.sucht ? 'disabled' : ''}>${S.sucht ? 'Wird gespeichert' : 'Suchen'}</button></form><p class="mu" role="status" id="sm">${esc(S.smeld || 'Dein Begriff wird in Airtable gespeichert. Claude sucht die Aktie und trägt Dividenden, Unternehmensinfo und Analyse ein.')}</p></section>
  ${rest.length ? `<section class="ganz"><h2>Suchbegriffe</h2>${rest.map(begriffZeile).join('')}</section>` : ''}
  ${
    P.length
      ? `<section class="ganz"><div class="fl" style="margin-bottom:12px"><h2 style="margin:0;font-size:22px">Dividendenrendite ${DIESES}</h2>${bn()}</div><p class="les">Gemessen am heutigen Kurs, ${bnWort()}.${merkSteuer()} Diese Aktien zählen nirgends in deinem Depot mit.</p>${
          P.length > 2
            ? wahl(
                'sort',
                'Sortieren nach',
                SORT[S.sort] ? S.sort : 'ren',
                Object.entries(SORT).map(([k, [n]]) => [k, n]),
                'margin-top:12px',
              )
            : ''
        }<div class="dk" style="margin-top:12px">${P.map(merkKachel).join('')}</div></section>`
      : ''
  }`;
};

// ---- Seite einer gesuchten Aktie ----
function merkSeite(id) {
  const p = merkWerte(id),
    { w, Z: T } = p,
    Y = JAHRE().filter((y) => imJahr(T, y).length),
    art = w.art || 'Gewinn',
    auf = suchen().some((z) => isins(z).includes(id));
  return `${aktienKopf(id, 'suche', 'Neue Aktien', zahltText(T))}
<section class="ganz">${kopfBn('Kennzahlen')}${S.netto ? `<p class="mu">${merkSteuer().trim()}</p>` : ''}</section>
${kennKacheln(
  [
    ['Aktueller Kurs', w.kurs ? eur(w.kurs) : 'fehlt', kursZusatz(w)],
    ['Kursänderung in einem Jahr', w.alt && w.kurs ? VZ(w.kurs / w.alt - 1) : 'offen'],
    [
      `Dividendenrendite ${DIESES}, ${bnWort()}`,
      oder(p.ren, PZ),
      T.some((t) => t.s && t.pay.startsWith(DIESES)) && 'zum Teil geschätzt',
    ],
    p.nj > DIESES && [`Dividendenrendite ${p.nj}, ${bnWort()}`, oder(p.renNj, PZ), 'geschätzt'],
    [w.art ? `Kurs geteilt durch ${esc(w.art)}` : 'KGV', oder(p.kgv, (v) => de(v, 1)), 'mit erwartetem Gewinn'],
    ['Ausschüttungsquote', oder(p.aus, (v) => PZ(v, 0)), `brutto, Anteil am ${esc(art)} ${p.nj}`],
    ['Ausländische Quellensteuer', PZ(w.q, 0)],
  ].filter(Boolean),
)}
${w.merk.length ? `<section><h2>Was auffällt</h2>${w.merk.map((x) => `<p>${esc(x)}</p>`).join('')}</section>` : ''}
${Y.length ? dividendeTeil(id, T, Y) : `<section><p>${w.info ? esc(w.info) : 'Zu dieser Aktie sind keine Dividenden eingetragen.'}</p></section>`}
${w.gtext ? `<section>${ueb(w)}</section>` : ''}
${Y.length ? zahlungenTeil(T, null, Y) : ''}
${auf ? `<section><button class="b" data-a="mweg" data-v="${esc(id)}">Von der Liste nehmen</button></section>` : ''}`;
}

// ---- Schreiben ----
// Suchbegriffe gehen sofort an Airtable. Ohne Verbindung bleibt der Text im Feld stehen.
async function merkliste(f) {
  S.sucht = 1;
  S.smeld = '';
  zeig();
  try {
    S.smeld = await f();
    merke();
  } catch (e) {
    S.smeld = e instanceof TypeError ? 'Keine Verbindung zu Airtable. Es wurde nichts geändert.' : e.message;
  }
  S.sucht = 0;
  zeig();
}
function begriffSenden(text) {
  const t = text.trim().replace(/\s+/g, ' ');
  S.such = t;
  if (S.sucht || !t) return;
  if (suchen().some((z) => String(z.Suchbegriff).toLowerCase() === t.toLowerCase())) {
    S.smeld = `„${t}“ steht schon auf deiner Liste.`;
    return zeig();
  }
  return merkliste(async () => {
    const z = await at(ML, {
      method: 'POST',
      body: JSON.stringify({ fields: { Suchbegriff: t, Status: 'offen', 'Gesucht am': heute } }),
    });
    DATEN.such = [...suchen(), { ...z.fields, rid: z.id }];
    S.such = '';
    return `„${t}“ ist gespeichert und wartet auf die Suche durch Claude.`;
  });
}
const begriffWeg = (rid) =>
  merkliste(async () => {
    try {
      await at(`${ML}/${rid}`, { method: 'DELETE' });
    } catch (e) {
      // auf einem anderen Gerät schon gelöscht
      if (e.status !== 404 && !(e.status === 403 && !(await saetze(ML)).some((x) => x.id === rid))) throw e;
    }
    DATEN.such = suchen().filter((z) => z.rid !== rid);
    return '';
  });
// Nimmt eine Aktie von der Liste. Fand der Begriff noch andere, bleiben die stehen.
function merkWeg(id) {
  S.tab = 'suche';
  scrollTo(0, 0);
  return merkliste(async () => {
    for (const z of suchen().filter((q) => isins(q).includes(id))) {
      const ISIN = isins(z)
        .filter((i) => i !== id)
        .join('\n');
      if (ISIN) await at(`${ML}/${z.rid}`, { method: 'PATCH', body: JSON.stringify({ fields: { ISIN } }) });
      else await at(`${ML}/${z.rid}`, { method: 'DELETE' });
      DATEN.such = ISIN
        ? suchen().map((q) => (q.rid === z.rid ? { ...q, ISIN } : q))
        : suchen().filter((q) => q.rid !== z.rid);
    }
    return `${WERTE[id].n} ist von der Liste genommen.`;
  });
}
