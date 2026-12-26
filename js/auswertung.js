'use strict';
// Auswertung des Depots (Reiter „Analyse“, Ansicht „Depot“).

const anaTab = () =>
  wahl(
    'ana',
    'Analyse',
    S.ana === 'w' ? 'w' : 'd',
    [
      ['d', 'Dividenden'],
      ['w', 'Depot'],
    ],
    'margin-bottom:18px',
  );
// Steuern auf Verkäufe als Zeile, nur wenn es welche gibt
const stWort = (st) => (st < 0 ? 'Steuererstattung aus Verkäufen' : 'Steuern auf Verkäufe');
const stZeile = (st, n = 0) =>
  Math.abs(st) < 0.005 ? '' : `<div class="zeile"><span>${stWort(st)}</span><span>${VE(-st, n)}</span></div>`;
// Depot gegen Indizes, seit dem ersten Kauf oder in einem Jahr
function vergleichTeil(tg, G) {
  const X = tg.l.length
    ? vergleich(
        tg.l.map((e) => e.id),
        G,
      )
    : [];
  if (!X.length) return '';
  const j = S.vgl === 'j',
    ich = { n: 'Dein Depot', ich: 1, pa: tg.pa, ges: tg.ges, jahr: j ? ertraege('j', G).pz : null },
    w = (q) => (j ? q.jahr : q.pa),
    R = [ich, ...X].filter((q) => w(q) != null).sort((a, b) => w(b) - w(a)),
    mx = Math.max(0.001, ...R.map((q) => Math.abs(w(q))));
  return `<section><div class="fl" style="margin-bottom:8px"><h2 style="margin:0">Vergleich mit dem Index</h2>${bn()}</div>${wahl(
    'vgl',
    'Zeitraum',
    j ? 'j' : 'g',
    [
      ['g', 'Pro Jahr seit Beginn'],
      ['j', 'Letztes Jahr'],
    ],
    'margin:8px 0 12px',
  )}${R.map(
    (q) =>
      `<button class="bz" data-a="det" data-v="vgl|"><span>${q.ich ? `<strong>${q.n}</strong>` : esc(q.n)}${j ? '' : `<small>Gewinn ${VE(q.ges)}</small>`}</span><b>${VZ(w(q))}</b><i style="width:${(Math.abs(w(q)) / mx) * 100}%${w(q) < 0 ? ';background:var(--ann)' : q.ich ? '' : ';background:var(--grau)'}"></i></button>`,
  ).join('')}<p class="mu" style="margin-top:12px">${
    j
      ? 'Dein Depot mit den heutigen Stückzahlen und Dividenden, die Indizes mit Dividenden. Alles in Euro.'
      : 'Als hättest du an denselben Tagen dasselbe Geld in den Index gesteckt und genauso viel entnommen.'
  }</p></section>`;
}
// Was beim Total Return fehlt oder nur angenommen ist
const trHinweis = (art, ohne, id) => {
  const t = [
    ohne.length
      ? `Nicht dabei: ${ohne.map(esc).join(', ')}. Dort fehlt der ${art === 'j' ? 'Vorjahreskurs' : 'Kaufkurs'}.`
      : '',
    art === 'j'
      ? 'Gerechnet mit deinen heutigen Stückzahlen.'
      : angenommen(id)
        ? 'Einige Kauftage sind angenommen, deshalb sind die Dividenden und die Rendite pro Jahr nur ungefähr.'
        : '',
    !S.netto
      ? ''
      : art === 'j'
        ? 'Netto gilt hier nur für die Dividenden.'
        : 'Netto sind die Steuern auf Dividenden und auf verkaufte Aktien abgezogen. Für Aktien, die du noch hast, fällt die Steuer auf den Kursgewinn erst beim Verkauf an.',
  ].filter(Boolean);
  return t.length ? `<p class="mu" style="margin-top:12px">${t.join(' ')}</p>` : '';
};
const verkauftTeil = () => {
  const G = grundlage(),
    l = verkauft().map((id) => ({
      id,
      w: holeWert(id),
      von: herkunft(id),
      e: herkunft(id) ? bilanz([id], G) : ertrag(id, 'k', G),
      d: K.filter((k) => k.w === id && k.art === 'v')
        .map((k) => k.d)
        .sort()
        .at(-1),
    }));
  l.sort((a, b) => (a.d < b.d ? 1 : -1));
  return l.length
    ? `<section class="ganz"><h2>Verkauft</h2>${l.map((q) => `<button class="zeile" data-a="wert" data-v="${esc(q.id)}"><span><b>${pkt(q.id)}${esc(q.w.n)}</b><br><span class="mu">verkauft am ${dat(q.d, 1)}</span></span><span style="text-align:right"><b>${q.e ? VE(q.e.ges) : 'offen'}</b><br><span class="mu">${q.von ? `zählt bei ${esc(holeWert(q.von).n)}` : q.e ? VZ(q.e.pz) : 'Kaufkurs fehlt'}</span></span></button>`).join('')}<p class="mu">Kursgewinn und Dividenden ${bnWort()} zusammen. Sie zählen nicht zum Depotwert.</p></section>`
    : '';
};
// ---- Analyse des Depots, ein Abschnitt je Funktion ----
// Zahlen, die mehrere Abschnitte brauchen: P Aktien im Depot nach Wert, mg davon mit Gewinnschätzung, gew deren Gewinn, alt Depotwert vor einem Jahr
function depotZahlen() {
  const nj = naechstesJahr();
  const P = aktiv()
    .map((id) => {
      const p = pos(id),
        w = p.w,
        d = termine(id)
          .filter((t) => t.pay.startsWith(nj))
          .reduce((a, t) => a + t.dps, 0);
      return {
        id,
        ...p,
        d,
        div: d * p.s,
        kgv: w.gw ? w.kurs / w.gw : null,
        aus: w.gw ? d / w.gw : null,
        ren: d / w.kurs,
        ver: w.alt ? w.kurs / w.alt - 1 : null,
      };
    })
    .sort((a, b) => b.v - a.v);
  const mg = P.filter((p) => p.kgv),
    gew = mg.reduce((a, p) => a + p.s * p.w.gw, 0),
    ma = P.filter((p) => p.ver != null),
    alt = ma.reduce((a, p) => a + p.s * p.w.alt, 0);
  return {
    nj,
    P,
    mg,
    gew,
    alt,
    wert: sum(P, 'v') || 1,
    kgv: gew ? sum(mg, 'v') / gew : 0,
    plus: sum(ma, 'v') - alt,
    div: sum(P, 'div'),
  };
}
const depotKopf = (
  X,
  tk,
) => `<section class="ganz">${anaTab()}<p>Dein Depot ist heute wert</p><div class="gross">${eur(X.wert, 0)}</div><p style="margin:6px 0 16px">${X.alt ? `Das sind ${eur(Math.abs(X.plus), 0)} ${X.plus >= 0 ? 'mehr' : 'weniger'} als vor einem Jahr, gerechnet mit deinen heutigen Stückzahlen.` : ''}</p>
  <div class="kz"><button data-a="det" data-v="ver|">Kursänderung in einem Jahr<b>${X.alt ? VZ(X.plus / X.alt) : '–'}</b></button><button data-a="det" data-v="kgv|">KGV des Depots<b>${X.kgv ? de(X.kgv, 1) : '–'}</b></button><button data-a="det" data-v="renk|">Dividendenrendite ${X.nj}<b>${PZ(X.div / X.wert)}</b></button><button data-a="det" data-v="trk|">Total Return seit Kauf<b>${tk.pz == null ? 'offen' : VZ(tk.pz)}</b></button></div></section>`;
// tk Aktien im Depot, tv verkaufte, tg alle zusammen
function gesamtTeil(tk, tv, tg) {
  if (!tg.l.length) return '';
  const start = ersterKauf(tg.l.map((e) => e.id));
  return `<section><div class="fl" style="margin-bottom:8px"><h2 style="margin:0">Gesamtrendite</h2>${bn()}</div><p class="les">Alles seit dem ersten Kauf im ${M[start.slice(5, 7) - 1]} ${start.slice(0, 4)}, auch die verkauften Aktien.</p><div class="kz"><button data-a="det" data-v="trg|">Insgesamt<b>${VZ(tg.pz)}</b></button><button data-a="det" data-v="trp|">Pro Jahr<b>${tg.pa == null ? '–' : VZ(tg.pa)}</b></button></div><div class="zeile" style="margin-top:12px"><span>Kursgewinne im Depot</span><span>${VE(tk.kurs)}</span></div>${tv.l.length ? `<div class="zeile"><span>Kursgewinne aus Verkäufen</span><span>${VE(tv.kurs)}</span></div>` : ''}<div class="zeile"><span>Gezahlte Dividenden ${bnWort()}</span><span>${VE(tg.div)}</span></div>${stZeile(tg.st)}<div class="zeile"><b>Zusammen</b><b>${VE(tg.ges)}</b></div>${trHinweis('k', tg.ohne)}</section>`;
}
// Total Return einer Gruppe: Summe und ein Balken je Aktie. ta ist 'k' (seit Kauf) oder 'j' (ein Jahr), mx der größte Wert aller Balken
function renditeListe(tr, ta, mx) {
  const zeile = (e) => {
    const kt = ta === 'k' ? kursTeile(e) : { selbst: e.kurs, ab: [] },
      abspaltung = kt.ab.map((a) => `<br>Abspaltung ${esc(a.n)} ${VE(a.kurs)}`).join(''),
      steuer = Math.abs(e.st) < 0.5 ? '' : `<br>Steuern auf Verkäufe ${VE(-e.st)}`;
    return `<button class="bz" data-a="det" data-v="tr${ta}|${esc(e.id)}"><span>${esc(e.w.n)}<small>Kurs ${VE(kt.selbst)}${abspaltung}<br>Dividenden ${VE(e.div)}${steuer}</small></span><b>${VZ(e.pz)}</b><i style="width:${(Math.abs(e.pz) / mx) * 100}%${fb(e.id)}${e.pz < 0 ? ';background:var(--ann)' : ''}"></i></button>`;
  };
  return `<div class="gross">${VZ(tr.pz)}</div>
  <div class="drei"><div><b>${VE(tr.kurs)}</b><br>Kurs</div><div><b>${VE(tr.div)}</b><br>Dividenden ${bnWort()}</div><div><b>${VE(tr.ges)}</b><br>zusammen</div></div>
  ${stZeile(tr.st)}
  ${[...tr.l]
    .sort((a, b) => b.pz - a.pz)
    .map(zeile)
    .join('')}`;
}
function renditenTeil(tk, tv, G) {
  const ta = S.tr === 'j' ? 'j' : 'k',
    tr = ta === 'j' ? ertraege('j', G) : tk,
    verk = ta === 'k' && tv.l.length ? tv : { l: [], ohne: [] },
    mx = Math.max(0.001, ...[...tr.l, ...verk.l].map((e) => Math.abs(e.pz)));
  return `<section><h2>Total Return je Aktie im Depot</h2><p class="les">Kursgewinn und gezahlte Dividenden ${bnWort()} zusammen${S.netto && ta === 'k' ? ', abzüglich Steuern auf Verkäufe' : ''}.</p>${wahl(
    'tr',
    'Zeitraum',
    ta,
    [
      ['k', 'Seit Kauf'],
      ['j', 'Ein Jahr'],
    ],
    'margin:8px 0 12px',
  )}${tr.l.length ? renditeListe(tr, ta, mx) : ''}${trHinweis(ta, tr.ohne)}</section>
  ${verk.l.length ? `<section class="abgesetzt"><h2>Total Return je verkaufte Aktie</h2><p class="les">Vom Kauf bis zum Verkauf, Kursgewinn und gezahlte Dividenden ${bnWort()} zusammen.</p>${renditeListe(verk, 'k', mx)}${verk.ohne.length ? `<p class="mu" style="margin-top:12px">Nicht dabei: ${verk.ohne.map(esc).join(', ')}. Dort fehlt der Kaufkurs.</p>` : ''}</section>` : ''}`;
}
function aufteilungTeil({ P, wert }) {
  const art = S.dauf || 'n',
    gr = {};
  for (const p of P) {
    const n = gruppe(p.w, art);
    gr[n] = (gr[n] || 0) + p.v;
  }
  const fremd = Object.entries(gr)
      .sort((a, b) => b[1] - a[1])
      .find(([n]) => n !== 'Euro'),
    g3 = P.slice(0, 3);
  return `<section><h2>Worin steckt dein Geld?</h2><p class="les">${
    P.length > 3
      ? `${g3
          .map((p) => esc(p.w.n))
          .join(', ')
          .replace(/, ([^,]*)$/, ' und $1')} machen ${PZ(sum(g3, 'v') / wert, 0)} des Depots aus.`
      : ''
  }</p>${wahl(
    'dauf',
    'Aufteilung',
    art,
    [
      ['n', 'Wert'],
      ['b', 'Branche'],
      ['w', 'Währung'],
    ],
    'margin-bottom:12px',
  )}
  ${kacheln(art === 'n' ? P.map((p) => ({ n: p.w.n, v: p.v, c: farbe(p.id), z: `data-a="det" data-v="pw|${esc(p.id)}"`, f: (v) => eur(v, 0) })) : gruppenK(P, art, 'v', 'pg', (v) => eur(v, 0)), art === 'n' ? 430 : 320)}${art === 'w' && fremd ? `<p class="les" style="margin-top:12px">Verliert ${fremd[0] === 'US-Dollar' ? 'der US-Dollar' : 'das Britische Pfund'} 10 % gegenüber dem Euro, sinkt dein Depotwert rechnerisch um ${eur(fremd[1] * 0.1, 0)}.</p>` : ''}</section>`;
}
// n Name, f Format, t Erklärung, g Wert für das ganze Depot, auf: kleinste zuerst
const kennzahlen = (X) => ({
  kgv: {
    n: 'KGV',
    f: (v) => de(v, 1),
    t: 'Kurs geteilt durch den erwarteten Gewinn je Aktie. Niedrig heißt günstig, oft aber auch, dass der Markt sinkende Gewinne erwartet.',
    g: X.kgv,
    auf: 1,
  },
  ren: {
    n: 'Div.-Rendite',
    f: (v) => PZ(v),
    t: `Erwartete Dividende ${X.nj} vor Steuern, gemessen am heutigen Kurs.`,
    g: X.div / X.wert,
  },
  aus: {
    n: 'Quote',
    f: (v) => PZ(v, 0),
    t: `Ausschüttungsquote: Anteil des erwarteten Gewinns, der ${X.nj} als Dividende fließt. Über 100 % zahlt eine Firma mehr aus, als sie verdient.`,
    g: X.gew ? sum(X.mg, 'div') / X.gew : 0,
  },
  ver: {
    n: '1 Jahr',
    f: (v) => VZ(v),
    t: 'Kursveränderung in einem Jahr in Euro, ohne Dividenden.',
    g: X.alt ? X.plus / X.alt : 0,
  },
});
function bewertungTeil(X) {
  const KZ = kennzahlen(X),
    q = S.kz || 'kgv',
    k = KZ[q],
    dlg = q === 'ren' ? 'renk' : q,
    gewinn = q === 'kgv' || q === 'aus',
    { P } = X,
    R = P.filter((p) => p[q] != null).sort((a, b) => (k.auf ? a[q] - b[q] : b[q] - a[q])),
    mx = Math.max(0.001, ...R.map((p) => Math.abs(p[q])));
  const zeile = (p) => {
    const v = p[q],
      art = p.w.art && gewinn ? ` <span class="mu">(${esc(p.w.art)})</span>` : '',
      rot = v < 0 || (q === 'aus' && v > 1) ? ';background:var(--ann)' : '';
    return `<button class="bz" data-a="det" data-v="${dlg}|${esc(p.id)}"><span>${esc(p.w.n)}${art}</span><b>${k.f(v)}</b><i style="width:${(Math.abs(v) / mx) * 100}%${rot}${fb(p.id)}"></i></button>`;
  };
  return `<section><h2>Wie sind die Aktien bewertet?</h2>${wahl(
    'kz',
    'Kennzahl',
    q,
    Object.entries(KZ).map(([i, x]) => [i, x.n]),
    'margin:8px 0 12px',
  )}<p class="les">${k.t}</p>
  <button class="bz" style="font-weight:700" data-a="det" data-v="${dlg}|"><span>Dein Depot</span><b>${k.f(k.g)}</b></button>
  ${R.map(zeile).join('')}
  ${gewinn && P.some((p) => p.w.art === 'FFO') ? '<p class="mu" style="margin-top:10px">FFO ist die übliche Gewinngröße für Immobilienfirmen und steht dort statt des Gewinns.</p>' : ''}</section>`;
}
const auffaelligTeil = (X) => `<section><h2>Was auffällt</h2>${[
  ...X.mg
    .filter((p) => p.aus > 1)
    .map(
      (p) =>
        `<b>${esc(p.w.n)}</b> dürfte ${X.nj} mehr ausschütten, als für die Firma an Gewinn erwartet wird (${PZ(p.aus, 0)}).`,
    ),
  ...X.P.flatMap((p) => (p.w.merk || []).map((x) => `<b>${esc(p.w.n)}:</b> ${esc(x)}`)),
  ...X.P.filter((p) => p.w.gebot > 0).map(
    (p) =>
      `<b>${esc(p.w.n)}:</b> Zum Angebotspreis wären deine Aktien ${eur(p.s * p.w.gebot, 0)} wert, das sind ${eur(Math.abs(p.s * p.w.gebot - p.v), 0)} ${p.s * p.w.gebot >= p.v ? 'mehr' : 'weniger'} als heute.`,
  ),
]
  .map((t) => `<p style="padding:10px 0;border-top:1px solid var(--ln)">${t}</p>`)
  .join('')}
  <p class="mu" style="padding-top:10px;border-top:1px solid var(--ln)">${kursText()}. Schätzungen können falsch liegen. Das ist keine Anlageberatung.</p></section>`;
function depotAna() {
  const X = depotZahlen(),
    G = grundlage(),
    [tk, tv, tg] = ['k', 'v', 'g'].map((art) => ertraege(art, G));
  return [
    depotKopf(X, tk),
    gesamtTeil(tk, tv, tg),
    vergleichTeil(tg, G),
    renditenTeil(tk, tv, G),
    aufteilungTeil(X),
    bewertungTeil(X),
    auffaelligTeil(X),
  ].join('');
}
