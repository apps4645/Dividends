'use strict';
// Dashboard „Depotstand“: was das Depot am Anfang und am Ende jedes Jahres wert war, als Kurve und als Zeitleiste.

// Je Jahr seit dem ersten Kauf: Wert am Anfang (letzter Handelstag davor) und am Ende, im laufenden Jahr der von heute.
// Dazwischen kamen neues Geld (neu), Netto-Dividenden (div) und Wertgewinn dazu. Neues Geld und Dividenden rechnet investiert(), der Wertgewinn
// ist der Rest: Kurse, Wechselkurse und Abspaltungen, nach Steuern auf Verkäufe. N, D und G sind dieselben Teile, zusammengezählt seit dem ersten Kauf.
// P sind die Aktien am Ende, ohne die ohne Kurs.
function staende(A) {
  const r = [];
  let anfang = 0,
    N = 0,
    D = 0;
  for (const { y, kauf, verkauf, steuer, neu, div } of investiert(A)) {
    const da = ids()
        .map((id) => {
          const p = posEnde(id, y);
          // fehlt der Jahresendkurs, hilft der Kurs aus dem Verlauf
          return { id, s: p.s, w: p.w, v: p.v > 0 || !(p.s > 1e-9) ? p.v : p.s * kursUm(id, `${y}-12-31`) };
        })
        .filter((p) => p.s > 1e-9),
      P = da.filter((p) => p.v > 0).sort((a, b) => b.v - a.v),
      ende = sum(P, 'v');
    N += neu;
    D += div;
    r.push({
      y,
      anfang,
      ende,
      kauf,
      verkauf,
      steuer,
      neu,
      div,
      gewinn: ende - anfang - neu - div,
      N,
      D,
      G: ende - N - D,
      P,
      ohne: da.filter((p) => !(p.v > 0)).map((p) => p.w.n),
    });
    anfang = ende;
  }
  return r;
}
// Teilt einen Depotwert zum Zeichnen auf: n neues Geld, d Dividenden, dazu der Gewinn oder, wenn weniger da ist als drinsteckt, der Verlust.
// Wurde mehr herausgeholt als von außen kam, verkleinert das zuerst den Teil aus Dividenden.
function standTeile(v, neu, div) {
  const drin = Math.max(0, neu + div),
    d = Math.min(Math.max(0, div), drin),
    n = drin - d;
  return { n, d, gewinn: Math.max(0, v - drin), verlust: Math.max(0, drin - v) };
}
// Depotwert als Punkte [Tag, Wert, neues Geld, Dividenden] von einem Tag bis zu einem anderen, alle „schritt“ Tage und an jedem Jahresende
function standVerlauf(A, von, bis, schritt) {
  const summen = (l) => {
      let s = 0;
      return l.sort((a, b) => a[0] - b[0]).map(([t, b]) => [t, (s += b)]);
    },
    am = (l, t) => l.findLast((q) => q[0] <= t)?.[1] || 0,
    div = summen(A.filter((z) => z.st === 'paid').map((z) => [TAG(z.pay), z.netto])),
    drin = summen([...K.map((k) => [TAG(k.d), -konto(k)]), ...verkaufSteuern(A).map((v) => [TAG(v.d), v.steuer])]),
    tage = new Set([bis]),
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
        const s = am(stand, t);
        return a + (s > 1e-9 && kurse.length ? s * (standAm(kurse, t) ?? kurse[0][1]) : 0);
      }, 0),
      am(drin, t) - am(div, t),
      am(div, t),
    ]);
}
// Die Teile mit ihrer Farbe. Gewinn und Verlust sind schraffiert, im Bild und in den Balken gleich.
const STANDTEILE = [
  ['n', 'Neues Geld'],
  ['d', 'Aus Dividenden'],
  ['gewinn', 'Wertgewinn'],
  ['verlust', 'Wertverlust'],
];
const standFeld = (k, stil = '') => `<i class="sf ${k}"${stil && ` style="${stil}"`}></i>`;
const endeWort = (y) => (y === DIESES ? 'Heute' : `Ende ${y}`);
// Kurve über alle Jahre mit einem Punkt je Jahresende oder über ein einzelnes Jahr (j)
function standBild(A, R, j) {
  const erster = TAG(ersterKauf(ids())),
    [a, b] = j ? [TAG(`${j - 1}-12-31`), TAG(`${j}-12-31`)] : [erster, TAG(heute)],
    von = Math.max(a, erster),
    P = standVerlauf(A, von, Math.min(b, TAG(heute)), j ? 1 : 7),
    // Schichten von unten nach oben, je Punkt [Unterkante, Oberkante]
    T = P.map(([, v, neu, div]) => {
      const q = standTeile(v, neu, div),
        drin = q.n + q.d;
      return { n: [0, q.n], d: [q.n, drin], gewinn: [drin, drin + q.gewinn], verlust: [drin - q.verlust, drin] };
    }),
    mx = Math.max(kleinst(), ...T.map((q) => q.gewinn[1])) * 1.06,
    stufe = geldStufe(mx),
    marken = [];
  for (let s = stufe; s <= mx; s += stufe) marken.push(s);
  const B = bildBreite(),
    U = LAGE.breit ? Math.min(420, Math.max(260, LAGE.hoch - 470)) : 220,
    // links stehen die Beträge, damit die Kurve sie nicht verdeckt
    L = Math.max(0, ...marken.map((s) => eur(s, 0).length)) * 7 + 8,
    X = (t) => +(L + ((t - a) / (b - a || 1)) * (B - L - 8)).toFixed(1),
    Y = (v) => +(U - (v / mx) * (U - 12)).toFixed(1),
    linie = (l) => l.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t)} ${Y(v)}`).join(''),
    schicht = ([k]) =>
      T.some((q) => q[k][1] - q[k][0] > mx / 1000)
        ? `<path class="${k}" d="${linie(P.map(([t], i) => [t, T[i][k][1]]))}${linie(P.map(([t], i) => [t, T[i][k][0]]).reverse()).replace('M', 'L')}Z"/>`
        : '',
    // Anteile am letzten Punkt. Bei einem Verlust ergäben sie zusammen mehr als 100 %, dann fehlen sie.
    [, wert, ...drin_] = P.at(-1),
    zuletzt = standTeile(wert, ...drin_),
    anteil = (k) => (k !== 'verlust' && wert > 0 && !(zuletzt.verlust > 0) ? ` ${PZ(zuletzt[k] / wert, 0)}` : ''),
    muster = (k) =>
      `<pattern id="st-${k}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7"/><path d="M0 0V7" stroke-width="5"/></pattern>`,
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
  return `<svg class="ku stb" style="margin-top:14px" viewBox="0 0 ${B} ${U + 26}" role="img" aria-label="Depotwert: ${j ? `${eur(P[0][1], 0)} am Anfang, ${eur(P.at(-1)[1], 0)} am Ende von ${j}` : R.map((q) => `${endeWort(q.y)} ${eur(q.ende, 0)}`).join(', ')}. Aufgeteilt in neues Geld, Dividenden und Wertgewinn.">${[
    `<defs>${muster('gewinn')}${muster('verlust')}</defs>`,
    ...STANDTEILE.map(schicht),
    ...marken.map(
      (s) =>
        `<path d="M${L} ${Y(s)}H${B}" stroke="var(--ink)" stroke-opacity=".14"/><text x="${L - 8}" y="${Y(s) + 4}" text-anchor="end">${eur(s, 0)}</text>`,
    ),
    `<path d="${linie(P)}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>`,
    `<path d="M${L} ${U}H${B}" stroke="var(--rand)" stroke-width="1.5"/>`,
    ...punkte.map(
      ([t, v]) =>
        `<circle cx="${X(t)}" cy="${Y(v)}" r="5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2.5"/>`,
    ),
    ...unten.map(([t, n, wo]) => `<text x="${X(t)}" y="${U + 20}" text-anchor="${wo}">${n}</text>`),
  ].join('')}</svg><div class="leg">${STANDTEILE.filter(([k]) => schicht([k]))
    .map(([k, n]) => `<span>${standFeld(k)}${n}${anteil(k)}</span>`)
    .join('')}</div>`;
}
// Zeitleiste: je Jahr zwei Balken, Anfang und Ende, der untere in seine Teile zerlegt. Antippen wählt das Jahr.
function standLeiste(R, j) {
  const Q = R.map((q) => ({ ...q, t: standTeile(q.ende, q.N, q.D) })),
    mx = Math.max(kleinst(), ...Q.map((q) => q.ende + q.t.verlust)),
    breit = (v) => `width:${((v / mx) * 100).toFixed(2)}%`,
    // bei einem Verlust reicht der Balken so weit, wie Geld drinsteckt, und das fehlende Stück ist schraffiert
    ende = ({ ende, t }) => {
      const n = Math.min(t.n, ende);
      return [
        ['n', n],
        ['d', Math.min(t.d, ende - n)],
        ['gewinn', t.gewinn],
        ['verlust', t.verlust],
      ]
        .filter(([, v]) => v > 0)
        .map(([k, v]) => standFeld(k, breit(v)))
        .join('');
    };
  return `<section class="zl standl"><h2 style="margin:0">Jahr für Jahr</h2>${Q.map(
    (q) =>
      `<button class="zm" data-a="sjz" data-v="${q.y}" aria-pressed="${q.y === j}"><span class="zk"><b>${q.y}</b></span><span class="sty"><span>Anfang</span><b>${eur(q.anfang, 0)}</b><span class="sbk">${q.anfang > 0 ? `<i class="a" style="${breit(q.anfang)}"></i>` : ''}</span><span>${q.y === DIESES ? 'Heute' : 'Ende'}</span><b>${eur(q.ende, 0)}</b><span class="sbk">${ende(q)}</span><small>${[
        ['Neues Geld', q.neu],
        ['Dividenden', q.div],
        [q.gewinn < 0 ? 'Wertverlust' : 'Wertgewinn', q.gewinn],
      ]
        .map(([n, v]) => `<span>${n} ${VE(v)}</span>`)
        .join('')}</small></span></button>`,
  ).join('')}<p class="mu">Tippe auf ein Jahr, um es oben genauer zu sehen.</p></section>`;
}
DASHBOARD.stand = (A) => {
  const R = staende(A),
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
          ...Object.fromEntries(['kauf', 'verkauf', 'steuer', 'neu', 'div', 'gewinn'].map((k) => [k, sum(R, k)])),
          ohne: [...new Set(R.flatMap((r) => r.ohne))],
        },
    jetzt = q.y === DIESES,
    // Aktien, die im gezeigten Zeitraum im Depot waren
    dabei = ids().filter((id) => !j || bestand(id, `${j}-01-01`) > 0 || K.some((k) => k.w === id && +k.d.slice(0, 4) === j)),
    geschaetzt = dabei.filter((id) => !tageskurse(holeWert(id)).length),
    schenk = dabei.filter((id) => !herkunft(id) && K.some((k) => k.w === id && !(k.k > 0) && (!j || +k.d.slice(0, 4) === j))),
    namen = (l) => esc(l.map((id) => holeWert(id).n).join(', ')),
    teil = (k, n, v) => [standFeld(k) + n, VE(v)],
    hinweise = [
      q.G >= 0 && `Die Prozente unter der Kurve zeigen, woraus dein Depot ${jetzt ? 'heute besteht' : `Ende ${j} bestand`}.`,
      'Neues Geld ist, was du über Dividenden und Verkaufserlöse hinaus in Aktien gesteckt hast. Dividenden zählen netto und gelten als wieder angelegt, wie unter „Investiert“.',
      `Im Wert${q.gewinn < 0 ? 'verlust' : 'gewinn'} stecken auch Dollar und Pfund${Math.abs(q.steuer) >= kleinst() ? ', und die Steuern auf Verkäufe sind schon abgezogen' : ''}.`,
      q.neu < 0 && 'Ein Minus bei neuem Geld heißt: So viel aus Dividenden oder Verkäufen blieb übrig.',
      geschaetzt.length &&
        (geschaetzt.length === dabei.length
          ? 'Zwischen deinen Käufen und den Jahresenden ist die Kurve geschätzt.'
          : `Für ${namen(geschaetzt)} fehlen Tageskurse, dort ist die Kurve zwischen bekannten Kursen geschätzt.`),
      schenk.length && `Ohne Kaufkurs: ${namen(schenk)}. Ihr Wert steckt im Wertgewinn.`,
      q.ohne.length && `Ohne Kurs und deshalb nicht dabei: ${esc(q.ohne.join(', '))}.`,
    ];
  return [
    kopf,
    `<section>${wahl('sj', 'Jahr', j, [['', 'Gesamt'], ...R.map((r) => [r.y, r.y])])}<h2 style="font-weight:500;font-size:16px;margin:16px 0 0">Depotwert ${jetzt ? 'heute' : `Ende ${j}`}</h2><div class="gross">${eur(q.ende, 0)}</div><p style="margin-top:6px">${
      j ? `Anfang ${j} waren es ${Math.abs(q.ende - q.anfang) < kleinst() ? 'genauso viel' : `${eur(q.anfang, 0)}, also ${VE(q.ende - q.anfang)}`}.` : `Seit deinem ersten Kauf im ${monatWort(ersterKauf(ids()))}.`
    }</p>${standBild(A, R, j)}<div style="margin-top:14px">${bloecke(
      [
        j && [`Anfang ${j}`, eur(q.anfang, 0)],
        teil('n', 'Neues Geld', q.neu),
        teil('d', 'Aus Dividenden', q.div),
        teil(q.gewinn < 0 ? 'verlust' : 'gewinn', q.gewinn < 0 ? 'Wertverlust' : 'Wertgewinn', q.gewinn),
        [endeWort(q.y), eur(q.ende, 0), 'summe'],
      ],
      [
        ['Käufe', eur(q.kauf, 0)],
        ['Verkäufe', VE(-q.verkauf)],
        Math.abs(q.steuer) >= kleinst() && ['Steuern auf Verkäufe', VE(q.steuer)],
        ['Neues Geld und Dividenden', (q.neu + q.div < 0 ? '− ' : '') + eur(Math.abs(q.neu + q.div), 0), 'summe'],
      ],
    )}</div><p class="mu" style="margin-top:10px">${hinweise.filter(Boolean).join(' ')}</p></section>`,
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
