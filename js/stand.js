'use strict';
// Dashboard „Depotstand“: was das Depot am Anfang und am Ende jedes Jahres wert war, als Kurve und als Zeitleiste.

// Je Jahr seit dem ersten Kauf: Wert am Anfang (letzter Handelstag davor) und am Ende, im laufenden Jahr der von heute.
// Der Unterschied besteht aus Käufen, Verkäufen und dem Rest: Kursen, Wechselkursen und Abspaltungen. P sind die Aktien am Ende, ohne die ohne Kurs.
function staende() {
  const erster = ersterKauf(ids());
  if (!erster) return [];
  const r = [];
  let anfang = 0;
  for (let y = +erster.slice(0, 4); y <= DIESES; y++) {
    const da = ids()
        .map((id) => {
          const p = posEnde(id, y);
          // fehlt der Jahresendkurs, hilft der Kurs aus dem Verlauf
          return { id, s: p.s, w: p.w, v: p.v > 0 || !(p.s > 1e-9) ? p.v : p.s * kursUm(id, `${y}-12-31`) };
        })
        .filter((p) => p.s > 1e-9),
      P = da.filter((p) => p.v > 0).sort((a, b) => b.v - a.v),
      l = K.filter((k) => +k.d.slice(0, 4) === y),
      betrag = (v) => l.filter((k) => (k.art === 'v') === v).reduce((a, k) => a + k.s * k.k, 0),
      [kauf, verkauf, ende] = [betrag(false), betrag(true), sum(P, 'v')];
    r.push({
      y,
      anfang,
      ende,
      kauf,
      verkauf,
      kurse: ende - anfang - kauf + verkauf,
      P,
      ohne: da.filter((p) => !(p.v > 0)).map((p) => p.w.n),
    });
    anfang = ende;
  }
  return r;
}
// Depotwert als Punkte [Tag, Wert] von einem Tag bis zu einem anderen, alle „schritt“ Tage und an jedem Jahresende
function standVerlauf(von, bis, schritt) {
  const tage = new Set([bis]),
    W = ids().map((id) => {
      let s = 0;
      return {
        kurse: kursreihe(id),
        stand: inReihe(K.filter((k) => k.w === id)).map((k) => [TAG(k.d), (s += k.art === 'v' ? -k.s : k.s)]),
      };
    });
  for (let t = von; t < bis; t += schritt) tage.add(t);
  for (let y = +TAGNAME(von).slice(0, 4); TAG(`${y}-12-31`) < bis; y++) tage.add(TAG(`${y}-12-31`));
  return [...tage]
    .filter((t) => t >= von)
    .sort((a, b) => a - b)
    .map((t) => [
      t,
      W.reduce((a, { kurse, stand }) => {
        const s = stand.findLast((q) => q[0] <= t)?.[1] || 0;
        return a + (s > 1e-9 && kurse.length ? s * (standAm(kurse, t) ?? kurse[0][1]) : 0);
      }, 0),
    ]);
}
const endeWort = (y) => (y === DIESES ? 'Heute' : `Ende ${y}`);
// Kurve über alle Jahre mit einem Punkt je Jahresende oder über ein einzelnes Jahr (j)
function standBild(R, j) {
  const erster = TAG(ersterKauf(ids())),
    [a, b] = j ? [TAG(`${j - 1}-12-31`), TAG(`${j}-12-31`)] : [erster, TAG(heute)],
    von = Math.max(a, erster),
    P = standVerlauf(von, Math.min(b, TAG(heute)), j ? 1 : 7),
    mx = Math.max(kleinst(), ...P.map((p) => p[1])) * 1.06,
    stufe = geldStufe(mx),
    marken = [];
  for (let s = stufe; s <= mx; s += stufe) marken.push(s);
  const B = bildBreite(),
    U = LAGE.breit ? Math.min(420, Math.max(260, LAGE.hoch - 470)) : 220,
    // links stehen die Beträge, damit die Kurve sie nicht verdeckt
    L = Math.max(0, ...marken.map((s) => eur(s, 0).length)) * 7 + 8,
    X = (t) => +(L + ((t - a) / (b - a || 1)) * (B - L - 8)).toFixed(1),
    Y = (v) => +(U - (v / mx) * (U - 12)).toFixed(1),
    kurve = P.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t)} ${Y(v)}`).join(''),
    punkte = j
      ? [P[0], P.at(-1)]
      : R.map((q) => P.find((p) => p[0] === Math.min(TAG(heute), TAG(`${q.y}-12-31`)))).filter(Boolean),
    // Beschriftung unten: die Jahre, jeweils in ihrer Mitte, oder jedes Vierteljahr
    schritt = Math.ceil(R.length / (LAGE.breit ? 12 : 5)),
    unten = j
      ? [1, 4, 7, 10].map((m) => [TAG(`${j}-${String(m).padStart(2, '0')}-01`), M[m - 1].slice(0, 3), 'start'])
      : R.filter((q, i) => (R.length - 1 - i) % schritt === 0)
          .map((q) => [Math.max(a, TAG(`${q.y}-01-01`)), Math.min(b, TAG(`${q.y}-12-31`)), q.y])
          // ein angebrochenes Jahr am Rand ist zu schmal für seine Zahl
          .filter(([v, z]) => R.length === 1 || X(z) - X(v) > 24 / schritt)
          .map(([v, z, y]) => [(v + z) / 2, y, 'middle']);
  return `<svg class="ku" style="margin-top:14px" viewBox="0 0 ${B} ${U + 26}" role="img" aria-label="Depotwert: ${j ? `${eur(P[0][1], 0)} am Anfang, ${eur(P.at(-1)[1], 0)} am Ende von ${j}` : R.map((q) => `${endeWort(q.y)} ${eur(q.ende, 0)}`).join(', ')}">${[
    ...marken.map(
      (s) =>
        `<path d="M${L} ${Y(s)}H${B}" stroke="var(--ln)"/><text x="${L - 8}" y="${Y(s) + 4}" text-anchor="end">${eur(s, 0)}</text>`,
    ),
    `<path d="${kurve}L${X(P.at(-1)[0])} ${U}L${X(P[0][0])} ${U}Z" fill="var(--akz)" fill-opacity=".16"/>`,
    `<path d="${kurve}" fill="none" stroke="var(--akz)" stroke-width="2.5" stroke-linejoin="round"/>`,
    `<path d="M${L} ${U}H${B}" stroke="var(--rand)" stroke-width="1.5"/>`,
    ...punkte.map(
      ([t, v]) =>
        `<circle cx="${X(t)}" cy="${Y(v)}" r="5.5" fill="var(--akz)" stroke="var(--bg)" stroke-width="2.5"/>`,
    ),
    ...unten.map(([t, n, wo]) => `<text x="${X(t)}" y="${U + 20}" text-anchor="${wo}">${n}</text>`),
  ].join('')}</svg>`;
}
// Zeitleiste: je Jahr zwei Balken, Anfang und Ende. Antippen wählt das Jahr.
function standLeiste(R, j) {
  const mx = Math.max(kleinst(), ...R.map((q) => q.ende)),
    balken_ = (n, v, art) =>
      `<span>${n}</span><b>${eur(v, 0)}</b><i${art} style="width:${((v / mx) * 100).toFixed(1)}%"></i>`,
    // Vorzeichen und Betrag bleiben in einer Zeile
    fest = (v, text = '') => `<span style="white-space:nowrap">${text}${VE(v)}</span>`;
  return `<section class="zl standl"><h2 style="margin:0">Jahr für Jahr</h2>${R.map(
    (q) =>
      `<button class="zm" data-a="sjz" data-v="${q.y}" aria-pressed="${q.y === j}"><span class="zk"><b>${q.y}</b></span><span class="sty">${balken_('Anfang', q.anfang, ' class="a"')}${balken_(q.y === DIESES ? 'Heute' : 'Ende', q.ende, '')}<small>${fest(q.ende - q.anfang)}, ${fest(q.kurse, 'Kurse allein ')}</small></span></button>`,
  ).join('')}<p class="mu">Tippe auf ein Jahr, um es oben genauer zu sehen.</p></section>`;
}
DASHBOARD.stand = () => {
  const R = staende(),
    kopf = dashKopf(
      'Wie ist dein Depot gewachsen?',
      'Was deine Aktien am Anfang und am Ende jedes Jahres zusammen wert waren.',
      '',
    );
  if (!R.length)
    return [kopf, '<section><p class="mu">Hier erscheint etwas, sobald ein Kauf eingetragen ist.</p></section>'];
  const j = R.some((q) => q.y === +S.sj) ? +S.sj : '',
    q = j
      ? R.find((r) => r.y === j)
      : {
          ...R.at(-1),
          anfang: 0,
          ...Object.fromEntries(['kauf', 'verkauf', 'kurse'].map((k) => [k, sum(R, k)])),
          ohne: [...new Set(R.flatMap((r) => r.ohne))],
        },
    jetzt = q.y === DIESES,
    // Aktien, die im gezeigten Zeitraum im Depot waren
    dabei = ids().filter((id) => !j || bestand(id, `${j}-01-01`) > 0 || K.some((k) => k.w === id && +k.d.slice(0, 4) === j)),
    geschaetzt = dabei.filter((id) => !tageskurse(holeWert(id)).length),
    schenk = dabei.filter((id) => !herkunft(id) && K.some((k) => k.w === id && !(k.k > 0) && (!j || +k.d.slice(0, 4) === j))),
    namen = (l) => esc(l.map((id) => holeWert(id).n).join(', ')),
    hinweise = [
      geschaetzt.length &&
        (geschaetzt.length === dabei.length
          ? 'Zwischen deinen Käufen und den Jahresenden ist die Kurve geschätzt.'
          : `Für ${namen(geschaetzt)} fehlen Tageskurse, dort ist die Kurve zwischen bekannten Kursen geschätzt.`),
      'Dividenden zählen hier nur, wenn du davon Aktien gekauft hast. In der Kursveränderung stecken auch Dollar und Pfund.',
      schenk.length && `Ohne Kaufkurs: ${namen(schenk)}. Ihr Wert steckt in der Kursveränderung.`,
      q.ohne.length && `Ohne Kurs und deshalb nicht dabei: ${esc(q.ohne.join(', '))}.`,
    ];
  return [
    kopf,
    `<section>${wahl('sj', 'Jahr', j, [['', 'Gesamt'], ...R.map((r) => [r.y, r.y])])}<h2 style="font-weight:500;font-size:16px;margin:16px 0 0">Depotwert ${jetzt ? 'heute' : `Ende ${j}`}</h2><div class="gross">${eur(q.ende, 0)}</div><p style="margin-top:6px">${
      j ? `Anfang ${j} waren es ${Math.abs(q.ende - q.anfang) < kleinst() ? 'genauso viel' : `${eur(q.anfang, 0)}, also ${VE(q.ende - q.anfang)}`}.` : `Seit deinem ersten Kauf im ${monatWort(ersterKauf(ids()))}.`
    }</p>${standBild(R, j)}<div style="margin-top:14px">${bloecke([
      j && [`Anfang ${j}`, eur(q.anfang, 0)],
      ['Käufe', VE(q.kauf)],
      ['Verkäufe', VE(-q.verkauf)],
      ['Kursveränderung', VE(q.kurse), 'farbig'],
      [endeWort(q.y), eur(q.ende, 0), 'summe'],
    ])}</div><p class="mu" style="margin-top:10px">${hinweise.filter(Boolean).join(' ')}</p></section>`,
    standLeiste(R, j),
    j
      ? `<section><h2>Was ${jetzt ? 'steckt heute' : `steckte Ende ${j}`} drin?</h2>${
          q.P.length
            ? balken(
                q.P.map((p) => ({ id: p.id, n: p.w.n, z: `${stk(p)}, ${PZ(p.v / q.ende)}`, v: p.v, ziel: zuWert(p.id) })),
                (v) => eur(v, 0),
              )
            : `<p class="mu">Ende ${j} lag keine Aktie im Depot.</p>`
        }</section>`
      : '',
  ];
};
