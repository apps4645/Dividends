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
// Beträge am Rand des Bildes, kurz, damit auf dem Handy Platz für die Kurve bleibt
const standMarke = (v) =>
  v >= 1e6
    ? `${de(v / 1e6, 2).replace(/,?0+$/, '')} Mio.`
    : v >= 1000 && v % 500 === 0
      ? `${de(v / 1000, 1).replace(/,0$/, '')} Tsd.`
      : eur(v, 0);
// Veränderung vom vorigen Jahresende, gemessen am Wert von damals. Im ersten Jahr gibt es keine.
const standPlus = (q) => (q.anfang > 0 ? q.ende / q.anfang - 1 : null);
const endeWort = (y) => (y === DIESES ? 'Heute' : `Ende ${y}`);
// Kurve über alle Jahre mit einem Punkt je Jahresende oder über ein einzelnes Jahr (j)
function standBild(A, R, j) {
  const erster = TAG(ersterKauf(ids())),
    // das laufende Jahr bekommt von Anfang an fast seine ganze Breite, sonst lägen im Januar die letzten zwei Punkte aufeinander
    [a, b] = j
      ? [TAG(`${j - 1}-12-31`), TAG(`${j}-12-31`)]
      : [erster, Math.max(TAG(heute), R.length > 1 ? TAG(`${DIESES - 1}-12-31`) + 330 : 0)],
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
  const // über der Kurve ist Platz für die Pfeile
    KOPF = j ? 12 : 46,
    U = (LAGE.breit ? Math.min(420, Math.max(260, LAGE.hoch - 470)) : 220) + KOPF - 12,
    // links stehen die Beträge, damit die Kurve sie nicht verdeckt
    L = Math.max(0, ...marken.map((s) => standMarke(s).length)) * 6.5 + 8,
    // je Jahr mindestens 34 Punkte, sonst stoßen die Zahlen an den Pfeilen aneinander. Dann lässt sich das Bild wischen.
    passend = bildBreite(),
    B = j ? passend : Math.max(passend, Math.ceil(L + 8 + ((b - a) / 365) * 34)),
    X = (t) => +(L + ((t - a) / (b - a || 1)) * (B - L - 8)).toFixed(1),
    Y = (v) => +(U - (v / mx) * (U - KOPF)).toFixed(1),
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
          .map(([v, z, y]) => [(v + z) / 2, y, 'middle']),
    // Pfeile von Jahresende zu Jahresende, darüber liegt je Jahr ein Knopf für die Einzelheiten
    spruenge = j
      ? []
      : R.slice(1).flatMap((q, i) => {
          const [p, z] = [punkte[i], punkte[i + 1]],
            w = standPlus(q);
          return p && z && w != null ? [{ q, w, p, z }] : [];
        }),
    pfeil = ({ w, p, z }) => {
      const [x0, y0, x1, y1] = [X(p[0]) + 3, Y(p[1]) - 9, X(z[0]) - 3, Y(z[1]) - 9],
        // der Bogen bleibt auch über den Spitzen dazwischen
        spitze = Math.min(...P.filter((r) => r[0] >= p[0] && r[0] <= z[0]).map((r) => Y(r[1]))),
        hoehe = Math.max(4, Math.min(Math.min(y0, y1) - 20, (8 * (spitze - 8) - y0 - y1) / 6)),
        gipfel = (y0 + y1 + 6 * hoehe) / 8,
        farbe = w < 0 ? 'var(--ann)' : 'var(--akz)',
        zahl_ = `<text x="${Math.max((x0 + x1) / 2, x0 + 15)}" y="${gipfel - 6}">${VZ(w, Math.abs(w) < 0.1 ? 1 : 0)}</text>`;
      // in den ersten Wochen des Jahres ist für den Bogen noch kein Platz
      if (x1 - x0 < 8) return zahl_;
      return `<path d="M${x0} ${y0}C${x0} ${hoehe} ${x1} ${hoehe} ${x1} ${y1}" stroke="${farbe}"/><path d="M${x1 - 4} ${y1 - 6}l4 5 4-5" stroke="${farbe}"/>${zahl_}`;
    },
    teil = (x) => `${((x / B) * 100).toFixed(3)}%`,
    knopf = ({ q, w, p }) =>
      `<button ${zuFenster('sd', q.y)} style="left:${teil(X(p[0]))};width:${teil(X(Math.min(b, TAG(`${q.y}-12-31`))) - X(p[0]))}" aria-label="Von Ende ${q.y - 1} bis ${q.y === DIESES ? 'heute' : `Ende ${q.y}`}: ${VZ(w)}, ${VE(q.ende - q.anfang)}"></button>`,
    svg = `<svg class="ku stb" viewBox="0 0 ${B} ${U + 26}" role="img" aria-label="Depotwert: ${j ? `${eur(P[0][1], 0)} am Anfang, ${eur(P.at(-1)[1], 0)} am Ende von ${j}` : R.map((q) => `${endeWort(q.y)} ${eur(q.ende, 0)}`).join(', ')}. Aufgeteilt in neues Geld, Dividenden und Wertgewinn.">${[
      `<defs>${muster('gewinn')}${muster('verlust')}</defs>`,
      ...STANDTEILE.map(schicht),
      ...marken.map(
        (s) =>
          `<path d="M${L} ${Y(s)}H${B}" stroke="var(--ink)" stroke-opacity=".14"/><text x="${L - 8}" y="${Y(s) + 4}" text-anchor="end">${standMarke(s)}</text>`,
      ),
      `<path d="${linie(P)}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>`,
      `<path d="M${L} ${U}H${B}" stroke="var(--rand)" stroke-width="1.5"/>`,
      ...punkte.map(
        ([t, v]) => `<circle cx="${X(t)}" cy="${Y(v)}" r="5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2.5"/>`,
      ),
      ...unten.map(([t, n, wo]) => `<text x="${X(t)}" y="${U + 20}" text-anchor="${wo}">${n}</text>`),
      `<g class="stp">${spruenge.map(pfeil).join('')}</g>`,
    ].join('')}</svg>`,
    bild = `<div class="stw" style="margin-top:14px${B > passend ? `;width:${B}px` : ''}">${svg}${spruenge.map(knopf).join('')}</div>`;
  return `${B > passend ? `<div class="roll ende" tabindex="0" aria-label="Depotwert je Jahr">${bild}</div>` : bild}<div class="leg">${STANDTEILE.filter(
    ([k]) => schicht([k]),
  )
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
// Ein einzelnes Jahr oder, ohne j, alles seit dem ersten Kauf zusammengezählt
const standZeit = (R, j) =>
  j
    ? R.find((r) => r.y === j)
    : {
        ...R.at(-1),
        anfang: 0,
        ...Object.fromEntries(['kauf', 'verkauf', 'steuer', 'neu', 'div', 'gewinn'].map((k) => [k, sum(R, k)])),
        ohne: [...new Set(R.flatMap((r) => r.ohne))],
      };
const imStand = (d, j) => !j || +d.slice(0, 4) === j;
// Wertgewinn je Aktie: Wert am Ende (e) und Verkäufe (v), minus Wert am Anfang (a) und Käufe (k). Abspaltungen zählen bei der Aktie, aus der sie kommen.
function standJe(R, j) {
  const je = {},
    dazu = (id, feld, v) => {
      const zu = herkunft(id) || id;
      (je[zu] ??= { id: zu, a: 0, k: 0, v: 0, e: 0 })[feld] += v;
    };
  for (const p of standZeit(R, j).P) dazu(p.id, 'e', p.v);
  if (j) for (const p of R.find((r) => r.y === j - 1)?.P || []) dazu(p.id, 'a', p.v);
  for (const k of K) if (imStand(k.d, j)) dazu(k.w, k.art === 'v' ? 'v' : 'k', k.s * k.k);
  return Object.values(je).map((q) => ({ ...q, g: q.e + q.v - q.a - q.k }));
}
const standBalken = (R, j, runter) =>
  balken(
    standJe(R, j)
      .filter((q) => Math.abs(q.g) >= kleinst())
      .sort((a, b) => (runter ? a.g - b.g : b.g - a.g))
      .map((q) => ({ id: q.id, n: holeWert(q.id).n, v: q.g, ziel: zuFenster('sg', `${j}-${q.id}`) })),
    (v) => VE(v),
  );
const standWort = (v) => (v < 0 ? 'Wertverlust' : 'Wertgewinn');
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
    q = standZeit(R, j),
    zu = (art) => zuFenster('sz', `${art}-${j}`),
    jetzt = q.y === DIESES,
    // Aktien, die im gezeigten Zeitraum im Depot waren
    dabei = ids().filter(
      (id) => !j || bestand(id, `${j}-01-01`) > 0 || K.some((k) => k.w === id && +k.d.slice(0, 4) === j),
    ),
    geschaetzt = dabei.filter((id) => !tageskurse(holeWert(id)).length),
    schenk = dabei.filter(
      (id) => !herkunft(id) && K.some((k) => k.w === id && !(k.k > 0) && (!j || +k.d.slice(0, 4) === j)),
    ),
    namen = (l) => esc(l.map((id) => holeWert(id).n).join(', ')),
    teil = (k, n, v, art) => [standFeld(k) + n, VE(v), '', zu(art)],
    hinweise = [
      'Tippe auf eine Zeile, um zu sehen, was dahintersteckt.',
      q.G >= 0 &&
        `Die Prozente unter der Kurve zeigen, woraus dein Depot ${jetzt ? 'heute besteht' : `Ende ${j} bestand`}.`,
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
      j
        ? `Anfang ${j} waren es ${Math.abs(q.ende - q.anfang) < kleinst() ? 'genauso viel' : `${eur(q.anfang, 0)}, also ${VE(q.ende - q.anfang)}${standPlus(q) == null ? '' : ` oder ${VZ(standPlus(q))}`}`}.`
        : `Seit deinem ersten Kauf im ${monatWort(ersterKauf(ids()))}.`
    }${!j && R.length > 1 ? ' Die Pfeile zeigen die Veränderung zum vorigen Jahresende. Tippe darauf, um zu sehen, woraus sie besteht.' : ''}</p>${standBild(A, R, j)}<div style="margin-top:14px">${bloecke(
      [
        j && [`Anfang ${j}`, eur(q.anfang, 0), '', q.anfang > 0 && zu('a')],
        teil('n', 'Neues Geld', q.neu, 'n'),
        teil('d', 'Aus Dividenden', q.div, 'd'),
        teil(q.gewinn < 0 ? 'verlust' : 'gewinn', standWort(q.gewinn), q.gewinn, 'g'),
        [endeWort(q.y), eur(q.ende, 0), 'summe', zu('e')],
      ],
      [
        ['Käufe', eur(q.kauf, 0), '', zu('k')],
        ['Verkäufe', VE(-q.verkauf), '', q.verkauf > 0 && zu('v')],
        Math.abs(q.steuer) >= kleinst() && ['Steuern auf Verkäufe', VE(q.steuer), '', zu('s')],
        [
          'Neues Geld und Dividenden',
          (q.neu + q.div < 0 ? '− ' : '') + eur(Math.abs(q.neu + q.div), 0),
          'summe',
          zu('n'),
        ],
      ],
    )}</div><p class="mu" style="margin-top:10px">${hinweise.filter(Boolean).join(' ')}</p></section>`,
    standLeiste(R, j),
    j
      ? `<section><h2>Was ${jetzt ? 'steckt heute' : `steckte Ende ${j}`} drin?</h2>${
          q.P.length
            ? balken(
                q.P.map((p) => ({
                  id: p.id,
                  n: p.w.n,
                  z: `${stk(p)}, ${PZ(p.v / q.ende)}`,
                  v: p.v,
                  ziel: zuWert(p.id),
                })),
                (v) => eur(v, 0),
              )
            : `<p class="mu">Ende ${j} lag keine Aktie im Depot.</p>`
        }</section>`
      : '',
  ];
};
// Fenster hinter einem Pfeil: wie sich der Depotwert von einem Jahresende zum nächsten verändert hat und woraus das besteht
FENSTER.sd = (x, { A }) => {
  const R = staende(A),
    i = Math.max(
      0,
      R.findIndex((r) => r.y === +x),
    ),
    q = R[i],
    plus = standPlus(q),
    diff = q.ende - q.anfang,
    bis = q.y === DIESES ? 'heute' : `Ende ${q.y}`,
    // Anteil in Prozent vom Wert am Anfang, alle zusammen ergeben die ganze Veränderung
    teil = (k, n, v, art) => [
      `${standFeld(k)}${n}${plus == null ? '' : `<br><span class="mu">${VZ(v / q.anfang)}</span>`}`,
      VE(v),
      '',
      zuFenster('sz', `${art}-${q.y}`),
    ];
  return {
    titel: `Depotwert ${q.y}`,
    wert: plus == null ? VE(diff) : VZ(plus),
    unter: `Von Ende ${q.y - 1} bis ${bis}`,
    inhalt:
      bloecke(
        [
          [`Ende ${q.y - 1}`, eur(q.anfang, 0)],
          [bis === 'heute' ? 'Heute' : bis, eur(q.ende, 0)],
          ['Veränderung', VE(diff), 'summe'],
        ],
        [
          teil('n', 'Neues Geld', q.neu, 'n'),
          teil('d', 'Aus Dividenden', q.div, 'd'),
          teil(q.gewinn < 0 ? 'verlust' : 'gewinn', standWort(q.gewinn), q.gewinn, 'g'),
          [
            `Zusammen${plus == null ? '' : `<br><span class="mu" style="font-size:14px;font-weight:400">${VZ(plus)}</span>`}`,
            VE(diff),
            'summe',
          ],
        ],
      ) +
      zwischen(`Woher kommt der ${standWort(q.gewinn)}?`) +
      standBalken(R, q.y, q.gewinn < 0) +
      `<p class="mu">${[
        plus != null &&
          `Die Prozente beziehen sich auf den Wert Ende ${q.y - 1}. Neues Geld zählt mit, deshalb ist das nicht deine Rendite.`,
        Math.abs(q.steuer) >= kleinst() &&
          `Vom Wertgewinn sind ${eur(q.steuer, 0)} Steuern auf Verkäufe abgezogen, bei den einzelnen Aktien nicht.`,
        q.neu < 0 && 'Ein Minus bei neuem Geld heißt: So viel aus Dividenden oder Verkäufen blieb übrig.',
      ]
        .filter(Boolean)
        .join(' ')}</p>`,
    fuss: `<button class="b" data-a="sjz" data-v="${q.y}">Jahr ${q.y} zeigen</button>`,
  };
};
const kurzTag = (d) => `${dat(d)} ${d.slice(0, 4)}`;
// Käufe oder Verkäufe untereinander, der neueste oben
const standKaeufe = (l) =>
  `<div>${inReihe(l)
    .reverse()
    .map(
      (k) =>
        `<button class="zeile" ${zuWert(k.w)}><span>${pkt(k.w)}${esc(holeWert(k.w).n)}<br><span class="mu">${k.art === 'v' ? 'Verkauf ' : ''}${kurzTag(k.d)}${k.an ? ' (angenommen)' : ''}, ${stk(k)}${k.k > 0 ? ` zu ${eur(k.k, k.k < 10 ? 3 : 2)}` : herkunft(k.w) ? ', durch Abspaltung' : ', Kaufkurs fehlt'}</span></span><b>${eur(k.s * k.k, 0)}</b></button>`,
    )
    .join('')}</div>`;
// Dasselbe nach Jahren zum Aufklappen, wenn es um die ganze Zeit geht
const standJahre = (l, j) =>
  j || l.length < 9
    ? standKaeufe(l)
    : `<div>${[...new Set(l.map((k) => k.d.slice(0, 4)))]
        .sort()
        .reverse()
        .map((y, i) => {
          const h = l.filter((k) => k.d.startsWith(y));
          return `<details${i ? '' : ' open'}>${klapp(
            `${y}: ${eur(
              h.reduce((a, k) => a + k.s * k.k, 0),
              0,
            )}`,
          )}${standKaeufe(h)}</details>`;
        })
        .join('')}</div>`;
// Fenster hinter den Zeilen unter der Kurve, x ist „Art-Jahr“, ohne Jahr geht es um die ganze Zeit.
// a Anfang, e Ende, n neues Geld, d Dividenden, g Wertgewinn, k Käufe, v Verkäufe, s Steuern auf Verkäufe
FENSTER.sz = (x, { A }) => {
  const R = staende(A),
    [art, jahr] = x.split('-'),
    j = R.some((r) => r.y === +jahr) ? +jahr : '',
    q = standZeit(R, j),
    wann = j ? `${j}` : `seit ${R[0].y}`,
    zu = (a) => zuFenster('sz', `${a}-${j}`),
    minus = (v) => VE(-v),
    // je Jahr ein Balken, dahinter dasselbe Fenster für dieses Jahr
    jeJahr = (feld, f) =>
      j || R.length < 2
        ? ''
        : zwischen('Jahr für Jahr') +
          balken(
            R.filter((r) => Math.abs(r[feld]) >= kleinst())
              .reverse()
              .map((r) => ({ n: `${r.y}`, v: r[feld], ziel: zuFenster('sz', `${art}-${r.y}`) })),
            f,
          ),
    handel = (v) => {
      const l = K.filter((k) => (k.art === 'v') === v && imStand(k.d, j)),
        n = v ? ['Verkauf', 'Verkäufe'] : ['Kauf', 'Käufe'];
      return {
        titel: `${n[1]} ${wann}`,
        wert: eur(v ? q.verkauf : q.kauf, 0),
        unter: `${l.length} ${n[+(l.length !== 1)]}, ohne Gebühren`,
        inhalt: l.length ? standJahre(l, j) : `<p class="mu">Hier gibt es keine ${n[1]}.</p>`,
      };
    },
    depot = (P, titel, v) => ({
      titel,
      wert: eur(v, 0),
      unter: `${P.length} ${P.length === 1 ? 'Aktie' : 'Aktien'} im Depot`,
      inhalt: P.length
        ? balken(
            P.map((p) => ({
              id: p.id,
              n: p.w.n,
              z: `${stk(p)} zu ${eur(p.v / p.s)}, ${PZ(p.v / v)}`,
              v: p.v,
              ziel: zuWert(p.id),
            })),
            (b) => eur(b, 0),
          )
        : '<p class="mu">Da lag keine Aktie im Depot.</p>',
    }),
    F = {
      a: () => depot(R.find((r) => r.y === j - 1)?.P || [], j ? `Anfang ${j}` : 'Am Anfang', q.anfang),
      e: () => depot(q.P, endeWort(q.y), q.ende),
      k: () => handel(false),
      v: () => handel(true),
      n: () => ({
        titel: `Neues Geld ${wann}`,
        wert: VE(q.neu),
        unter: 'Was du über Dividenden und Verkaufserlöse hinaus in Aktien gesteckt hast',
        inhalt:
          bloecke([
            ['Käufe', eur(q.kauf, 0), '', zu('k')],
            ['Verkäufe', minus(q.verkauf), '', q.verkauf > 0 && zu('v')],
            Math.abs(q.steuer) >= kleinst() && ['Steuern auf Verkäufe', VE(q.steuer), '', zu('s')],
            ['Aus Dividenden', minus(q.div), '', q.div > 0 && zu('d')],
            ['Neues Geld', VE(q.neu), 'summe'],
          ]) +
          jeJahr('neu', (v) => VE(v)) +
          (q.neu < 0 ? '<p class="mu">Ein Minus heißt: So viel aus Dividenden oder Verkäufen blieb übrig.</p>' : ''),
      }),
      d: () => {
        const l = A.filter((z) => z.st === 'paid' && imStand(z.pay, j) && +z.pay.slice(0, 4) >= R[0].y),
          je = {};
        for (const z of l) (je[z.id] ??= []).push(z);
        return {
          titel: `Dividenden ${wann}`,
          wert: eur(q.div, 0),
          unter: `${l.length} ${l.length === 1 ? 'Zahlung' : 'Zahlungen'}, netto nach Steuern`,
          inhalt: !l.length
            ? '<p class="mu">Hier gibt es keine Zahlungen.</p>'
            : jeJahr('div', (v) => eur(v, 0)) +
              (j
                ? zwischen('Alle Zahlungen') +
                  `<div>${[...l]
                    .sort((a, b) => b.pay.localeCompare(a.pay))
                    .map(
                      (z) =>
                        `<button class="zeile" ${zuWert(z.id)}><span>${pkt(z.id)}${esc(holeWert(z.id).n)}<br><span class="mu">${kurzTag(z.pay)}, ${malText(z)}</span></span><b>${eur(z.netto)}</b></button>`,
                    )
                    .join('')}</div>`
                : '') +
              zwischen('Nach Aktie') +
              balken(
                Object.entries(je)
                  .map(([id, h]) => ({
                    id,
                    n: holeWert(id).n,
                    z: `${h.length} ${h.length === 1 ? 'Zahlung' : 'Zahlungen'}`,
                    v: sum(h, 'netto'),
                    ziel: zuWert(id),
                  }))
                  .sort((a, b) => b.v - a.v),
                (v) => eur(v, 0),
              ),
        };
      },
      g: () => ({
        titel: `${standWort(q.gewinn)} ${wann}`,
        wert: VE(q.gewinn),
        unter: 'Was Kurse und Wechselkurse ausgemacht haben',
        inhalt:
          standBalken(R, j, q.gewinn < 0) +
          (Math.abs(q.steuer) >= kleinst()
            ? bloecke([
                ['Alle Aktien zusammen', VE(q.gewinn + q.steuer)],
                ['Steuern auf Verkäufe', minus(q.steuer), '', zu('s')],
                [standWort(q.gewinn), VE(q.gewinn), 'summe'],
              ])
            : '') +
          jeJahr('gewinn', (v) => VE(v)),
      }),
      s: () => {
        const l = verkaufSteuern(A).filter((v) => imStand(v.d, j));
        return {
          titel: `Steuern auf Verkäufe ${wann}`,
          wert: VE(q.steuer).replace('+', ''),
          unter: 'Berechnet wie bei der Bank, mit Soli',
          inhalt: `<div>${l
            .reverse()
            .map(
              (v) =>
                `<button class="zeile" ${zuWert(v.id)}><span>${pkt(v.id)}${esc(holeWert(v.id).n)}<br><span class="mu">${kurzTag(v.d)}, ${v.gewinn < 0 ? 'Verlust' : 'Gewinn'} ${eur(Math.abs(v.gewinn), 0)}</span></span><b>${Math.abs(v.steuer) < kleinst() ? eur(0, 0) : VE(v.steuer).replace('+', '')}</b></button>`,
            )
            .join(
              '',
            )}</div><p class="mu">Verluste und der Rest vom Pauschbetrag senken die Steuer, auch bei anderen Verkäufen im selben Jahr. Ein Minus heißt: So viel gab es zurück.</p>`,
        };
      },
    };
  return (F[art] || F.n)();
};
// Wertgewinn einer Aktie, x ist „Jahr-Aktie“, ohne Jahr geht es um die ganze Zeit
FENSTER.sg = (x, { A }) => {
  const R = staende(A),
    i = x.indexOf('-'),
    id = x.slice(i + 1),
    j = R.some((r) => r.y === +x.slice(0, Math.max(0, i))) ? +x.slice(0, i) : '',
    q = standJe(R, j).find((p) => p.id === id) || { a: 0, k: 0, v: 0, e: 0, g: 0 },
    Q = standZeit(R, j),
    kinder = abspaltungen(id),
    l = K.filter((k) => (k.w === id || kinder.includes(k.w)) && imStand(k.d, j)),
    kurs = (P) => {
      const p = P?.find((p) => p.id === id);
      return p && p.v / p.s;
    },
    [k0, k1] = [j && kurs(R.find((r) => r.y === j - 1)?.P), kurs(Q.P)],
    ende = Q.y === DIESES ? 'heute' : `Ende ${Q.y}`;
  return {
    aktie: id,
    titel: `${pkt(id)}${esc(holeWert(id).n)}`,
    wert: VE(q.g),
    unter: `${standWort(q.g)} ${j || `seit ${R[0].y}`}`,
    inhalt:
      bloecke(
        [
          [`Wert ${ende}`, eur(q.e, 0)],
          q.v > 0 && ['Verkäufe', VE(q.v)],
          q.a > 0 && [`Wert Ende ${j - 1}`, VE(-q.a)],
          ['Käufe', VE(-q.k)],
          [standWort(q.g), VE(q.g), 'summe'],
        ],
        k0 && k1
          ? [
              [`Kurs Ende ${j - 1}`, eur(k0)],
              [`Kurs ${ende}`, eur(k1)],
              ['Kurs in Euro', VZ(k1 / k0 - 1), 'summe'],
            ]
          : [],
      ) +
      (l.length ? zwischen(`Käufe und Verkäufe ${j}`.trim()) + standKaeufe(l) : '') +
      (kinder.length
        ? `<p class="mu">Mitgezählt: ${esc(kinder.map((k) => holeWert(k).n).join(', '))}, durch Abspaltung.</p>`
        : ''),
  };
};
