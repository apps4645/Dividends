'use strict';
// Dashboard „Investiert“: wie viel Geld je Jahr in Aktien geflossen ist, in welche, und ob es aus Netto-Dividenden oder von außen kam.

// Je Jahr seit dem ersten Kauf: Käufe, Verkäufe, saldo (Käufe minus Verkäufe), gezahlte Netto-Dividenden und Steuern auf Verkäufe.
// neu ist, was darüber hinaus von außen kommen musste. Unter null blieb Geld aus Dividenden oder Verkäufen übrig.
// ausDiv ist der Teil des Geldes, den die Dividenden gedeckt haben. Gerechnet wird immer netto, denn nur das lässt sich wieder anlegen.
function investiert(A) {
  const erster = ersterKauf(ids());
  if (!erster) return [];
  const steuern = verkaufSteuern(A),
    r = [];
  for (let y = +erster.slice(0, 4); y <= DIESES; y++) {
    const l = K.filter((k) => +k.d.slice(0, 4) === y),
      betrag = (art) => l.reduce((a, k) => a + ((k.art === 'v') === (art === 'v') ? k.s * k.k : 0), 0),
      [kauf, verkauf] = [betrag('k'), betrag('v')],
      div = sum(
        imJahr(A, y).filter((z) => z.st === 'paid'),
        'netto',
      ),
      steuer = sum(
        steuern.filter((s) => +s.d.slice(0, 4) === y),
        'steuer',
      ),
      gebraucht = kauf - verkauf + steuer;
    r.push({
      y,
      l,
      kauf,
      verkauf,
      saldo: kauf - verkauf,
      div,
      steuer,
      neu: gebraucht - div,
      ausDiv: Math.max(0, Math.min(div, gebraucht)),
    });
  }
  return r;
}
// Käufe und Verkäufe je Aktie, der größte Zufluss zuerst. Abspaltungen kosten nichts und tauchen erst beim Verkauf auf.
function investiertJe(l, ganz) {
  const g = {};
  for (const k of inReihe(l)) if (k.k > 0) (g[k.w] ??= []).push(k);
  const teil = (h, art) => h.filter((k) => (k.art === 'v') === (art === 'v')),
    wert = (h) => h.reduce((a, k) => a + k.s * k.k, 0),
    wann = (h) => {
      const t = ganz ? h.map((k) => k.d.slice(0, 4)) : h.map((k) => M[k.d.slice(5, 7) - 1].slice(0, 3)),
        e = [...new Set(t)];
      return ganz && e.length > 1 ? `${e[0]} bis ${e.at(-1)}` : e.join(', ');
    };
  return Object.entries(g)
    .map(([id, h]) => {
      const [k, v] = [teil(h, 'k'), teil(h, 'v')],
        z =
          k.length && v.length
            ? `gekauft ${eur(wert(k), 0)}, verkauft ${eur(wert(v), 0)}`
            : `${v.length ? 'verkauft, ' : ''}${stk({ s: sum(h, 's') })}, ${wann(h)}`;
      return { id, n: holeWert(id).n, z, v: wert(k) - wert(v), ziel: zuWert(id) };
    })
    .sort((a, b) => b.v - a.v);
}
// Säule je Jahr: unten der Teil aus Dividenden, darüber das neue Geld. Antippen wählt das Jahr.
function investiertBild(R, j) {
  const mx = Math.max(kleinst(), ...R.map((q) => q.ausDiv + Math.max(0, q.neu))),
    tausend = mx >= 10000,
    H = 150,
    hoch = (v) => ((Math.max(0, v) / mx) * H).toFixed(1);
  return `<section class="abgesetzt"><h2>Jahr für Jahr</h2><p class="les">Käufe minus Verkäufe${tausend ? ', in Tausend Euro' : ' in Euro'}. Tippe auf ein Jahr.</p><div class="kraft inv">${R.map(
    (q) =>
      `<button data-a="fj" data-v="${q.y}" aria-pressed="${q.y === j}" aria-label="${q.y}: ${eur(q.saldo, 0)}"><b>${q.saldo < 0 ? '−' : ''}${de(Math.abs(q.saldo) / (tausend ? 1000 : 1), 0)}</b><span style="height:${H}px"><i style="height:${hoch(q.neu)}px;background:var(--neu)"></i><i style="height:${hoch(q.ausDiv)}px;background:var(--akz)"></i></span>${q.y}</button>`,
  ).join(
    '',
  )}</div><div class="leg"><span><i style="background:var(--akz)"></i>aus Netto-Dividenden</span><span><i style="background:var(--neu)"></i>neues Geld</span></div></section>`;
}
DASHBOARD.invest = (A) => {
  const R = investiert(A),
    kopf = dashKopf(
      'Wie viel ist reingeflossen?',
      'Was du in Aktien gesteckt hast, und ob es aus Dividenden oder von außen kam.',
      '',
    );
  if (!R.length)
    return [kopf, '<section><p class="mu">Hier erscheint etwas, sobald ein Kauf eingetragen ist.</p></section>'];
  const j = R.some((q) => q.y === +S.fj) ? +S.fj : '',
    summe = (q) => sum(R, q),
    q = j
      ? R.find((r) => r.y === j)
      : {
          l: R.flatMap((r) => r.l),
          ...Object.fromEntries(['kauf', 'verkauf', 'saldo', 'div', 'steuer', 'neu'].map((k) => [k, summe(k)])),
        },
    gebraucht = q.saldo + q.steuer,
    anteil = (v) => (gebraucht > 0 && v > 0 && q.neu >= 0 ? `<small>${PZ(v / gebraucht)}</small>` : ''),
    fehlt = [...new Set(q.l.filter((k) => !(k.k > 0) && !herkunft(k.w)).map((k) => holeWert(k.w).n))],
    je = investiertJe(q.l, !j);
  return [
    kopf,
    `<section>${wahl('fj', 'Jahr', j, [['', 'Gesamt'], ...R.map((r) => [r.y, r.y])])}<h2 style="font-weight:500;font-size:16px;margin:16px 0 0">Reingeflossen ${j ? j + (j === DIESES ? ' bisher' : '') : `seit ${R[0].y}`}, Käufe minus Verkäufe</h2><div class="gross">${q.saldo < 0 ? '− ' : ''}${eur(Math.abs(q.saldo), 0)}</div><div class="kz" style="margin:12px 0"><div class="hell">Aus Netto-Dividenden<b>${eur(q.neu < 0 ? Math.max(0, gebraucht) : q.div, 0)}</b>${anteil(q.div)}</div><div>${q.neu < 0 ? 'Nicht wieder angelegt' : 'Neues Geld von außen'}<b>${eur(Math.abs(q.neu), 0)}</b>${anteil(q.neu)}</div></div>${bloecke(
      [
        ['Käufe', eur(q.kauf, 0)],
        ['Verkäufe', (q.verkauf > 0 ? '− ' : '') + eur(q.verkauf, 0)],
        ['Reingeflossen', (q.saldo < 0 ? '− ' : '') + eur(Math.abs(q.saldo), 0), 'summe'],
      ],
      [
        Math.abs(q.steuer) >= kleinst() && ['Steuern auf Verkäufe', VE(q.steuer)],
        ['Gezahlte Dividenden netto', (q.div > 0 ? '− ' : '') + eur(q.div, 0)],
        [q.neu < 0 ? 'Nicht wieder angelegt' : 'Neues Geld von außen', eur(Math.abs(q.neu), 0), 'summe'],
      ],
    )}<p class="mu" style="margin-top:10px">Gerechnet ist so, als hättest du Dividenden und Verkaufserlöse eines Jahres zuerst wieder in Aktien gesteckt. Was du darüber hinaus gekauft hast, gilt als neues Geld.${fehlt.length ? ` Ohne Kaufkurs und deshalb nicht dabei: ${esc(fehlt.join(', '))}.` : ''}</p></section>`,
    investiertBild(R, j),
    `<section><h2>In welche Aktien?</h2><p class="les">Käufe minus Verkäufe ${j || `seit ${R[0].y}`}.</p>${je.length ? balken(je, (v) => VE(v)) : `<p class="mu">${j} hast du nichts gekauft oder verkauft.</p>`}</section>`,
  ];
};
