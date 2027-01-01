'use strict';
// Bestand, Termine und Steuern. Rechnet nur, zeichnet nichts.

// ---- Rechnen ----
const eigen = (k) => ({ n: k.name, kurs: k.kurs || k.k, z: null, dps: k.dps, mon: k.mon || [] });
const holeWert = (id) => {
  if (WERTE[id]) return WERTE[id];
  const k = K.find((x) => x.w === id && x.name);
  return k ? eigen(k) : null;
};
const ids = () => [...new Set(K.map((k) => k.w))].filter(holeWert);
const fehlt = () => new Set(K.map((k) => k.w)).size - ids().length;
// Werte, von denen heute noch Aktien im Depot liegen, und solche, die ganz verkauft sind
const aktiv = () => ids().filter((id) => bestand(id) > 0);
const verkauft = () => ids().filter((id) => !(bestand(id) > 0));
// Durch Abspaltung erhaltene Aktien haben keinen Kaufpreis. Ihr Ergebnis zählt bei der Aktie, aus der sie stammen.
const herkunft = (id) => {
  const von = WERTE[id]?.von;
  return von && von !== id && WERTE[von] && !WERTE[von].von && K.some((k) => k.w === von) ? von : '';
};
const abspaltungen = (id) => ids().filter((i) => herkunft(i) === id);
const mitAbspaltungen = (l) => l.flatMap((id) => [id, ...abspaltungen(id)]);
// Rendite einer Aktie aufgeteilt: ihr eigener Verkaufserlös, Wert und Kursgewinn und, getrennt davon, jede Abspaltung
const kursTeile = (e) => {
  const ohneDiv = { A: [], steuern: [] },
    { erloes, v, kurs } = bilanz([e.id], ohneDiv);
  return {
    erloes,
    v,
    selbst: kurs,
    ab: abspaltungen(e.id).map((id) => ({ id, n: holeWert(id).n, kurs: bilanz([id], ohneDiv).kurs })),
  };
};
// Euro je Einheit für eine Zahlung. Banken nehmen den EZB-Kurs vom Werktag vor dem Zahltag plus einen festen Aufschlag.
// bk: eingetragener Kurs der Bank, geht vor. Ohne EZB-Verlauf zählt der Schlusskurs vom Vortag, für künftige Zahlungen der heutige Kurs.
function zahlKurs(pay, u, bk) {
  if (u === '€') return 1;
  const t = TAG(pay),
    vortag = (l) => l?.findLast((q) => q[0] < t),
    b = pay <= heute && vortag(FX_BANK[u]?.l),
    l = FX_ALT[u],
    je =
      bk > 0
        ? bk
        : b && t - b[0] <= 7
          ? b[1] + FX_BANK[u].auf
          : l?.length && t <= l.at(-1)[0]
            ? (vortag(l) || l[0])[1]
            : 0;
  return je ? 1 / je / (u === 'Pence' ? 100 : 1) : FX[u];
}
function termine(id) {
  const w = holeWert(id);
  if (!w) return [];
  if (w.z)
    return w.z
      .filter((z) => !(w.ab && E.ueb && z[1] >= w.ab))
      .map(([ex, pay, p, s, u, bk]) => ({ ex, pay, p, dps: p * zahlKurs(pay, u || w.u, bk), s, u: u || w.u }));
  const r = [];
  for (let j = J0; j <= J1; j++)
    for (const m of w.mon) {
      const mm = String(m).padStart(2, '0');
      r.push({ ex: `${j}-${mm}-01`, pay: `${j}-${mm}-15`, dps: w.dps, s: 's' });
    }
  return r;
}
// Zahlungen oder Termine eines Jahres, eines Monats (1 bis 12) und die Dividende je Aktie in einem Jahr
const imJahr = (l, j) => l.filter((z) => z.pay.startsWith(j)),
  imMonat = (l, m) => l.filter((z) => +z.pay.slice(5, 7) === m),
  dpsJahr = (id, j) => sum(imJahr(termine(id), j), 'dps');
// Käufe und Verkäufe der Zeit nach, am selben Tag Käufe zuerst
const inReihe = (l) => {
  const wann = (k) => k.d + (k.art === 'v' ? 1 : 0);
  return [...l].sort((a, b) => (wann(a) < wann(b) ? -1 : wann(a) > wann(b) ? 1 : 0));
};
// Betrag einer Transaktion: Käufe minus, Verkäufe plus. Gebühren bleiben überall außen vor, nur die Steuer auf Verkäufe rechnet mit ihnen.
const konto = (k) => (k.art === 'v' ? k.s * k.k : -k.s * k.k);
const bestand = (id, tag) =>
  K.filter((k) => k.w === id && (!tag || k.d < tag)).reduce((a, k) => a + (k.art === 'v' ? -k.s : k.s), 0);
// Sind alle Dividenden dieses Jahres bekannt? Im ersten Jahr mit Daten fehlen oft die Zahlungen vor dem Kauf.
function jahrKomplett(id, j) {
  const T = termine(id);
  if (!T.length) return true;
  const erstes = +T[0].pay.slice(0, 4),
    n = (y) => imJahr(T, y).length;
  return +j > erstes || (+j === erstes && n(erstes) >= n(erstes + 1));
}
// Lag die Aktie am Ende des Jahres noch im Depot? Nach dem Verkauf sind keine Dividenden mehr eingetragen, ein Vergleich wäre falsch.
const gehalten = (id, j) => bestand(id, `${+j + 1}-01-01`) > 0;
// Jahre, für die es zu einer Aktie Dividenden geben kann: bei verkauften nur bis zum Verkauf
const jahreVon = (id) => {
  if (bestand(id) > 0) return JAHRE();
  const ende = Math.max(...K.filter((k) => k.w === id).map((k) => +k.d.slice(0, 4)));
  return JAHRE().filter((y) => y <= ende);
};
// Zahltag vorbei, aber in Airtable steht noch der geschätzte Betrag
const nochGeschaetzt = (A) => A.filter((z) => z.st === 'paid' && z.s && WERTE[z.id]);
const status = (t) => (t.pay <= heute ? 'paid' : t.s ? 'est' : 'ann');
// bis 2022 lag der Pauschbetrag bei 801 statt 1.000 Euro
const pauschbetrag = (jahr) => (jahr < '2023' ? E.frei * 0.801 : E.frei);
// Alle Zahlungen seit dem ersten Kauf, mit Steuern
function alle() {
  const r = [];
  for (const id of ids())
    for (const t of termine(id)) {
      const s = bestand(id, t.ex);
      if (s > 0) r.push({ ...t, id, s_: s, st: status(t), brutto: s * t.dps });
    }
  r.sort((a, b) => (a.pay < b.pay ? -1 : 1));
  return versteuern(r);
}
// Ergänzt Zahlungen, nach Zahltag geordnet, um Steuern, Netto und v, den Betrag nach dem Schalter Brutto/Netto
// Mit „ohneFrei“ zählt kein Pauschbetrag.
function versteuern(r, ohneFrei) {
  // Bei Fonds bleibt zuerst die Teilfreistellung außen vor. Dann der Freibetrag, dann 25 % mit Anrechnung der Quellensteuer (Überhang bleibt im Jahrestopf), Soli und Kirchensteuer darauf
  const rest = {},
    topf = {};
  for (const z of r) {
    const j = z.pay.slice(0, 4);
    rest[j] ??= ohneFrei ? 0 : pauschbetrag(j);
    topf[j] ??= 0;
    z.teil = z.brutto * (holeWert(z.id).tf || 0);
    z.frei = Math.min(rest[j], z.brutto - z.teil);
    rest[j] -= z.frei;
    const st = z.brutto - z.teil - z.frei;
    z.quelle = z.brutto * (holeWert(z.id).q || 0);
    topf[j] += z.quelle;
    const an = Math.min(topf[j], st / 4);
    topf[j] -= an;
    z.kest = (st - 4 * an) / (4 + E.ki);
    z.soli = z.kest * 0.055;
    z.kirche = z.kest * E.ki;
    z.netto = z.brutto - z.quelle - z.kest - z.soli - z.kirche;
    z.v = S.netto ? z.netto : z.brutto;
  }
  return r;
}
const sum = (l, q = 'v') => l.reduce((a, x) => a + x[q], 0);
// Anteil eines Jahres, der an einem Tag noch bevorsteht: vor dem Jahr 1, nach dem Jahr 0
const restJahr = (d, j) => {
  const a = TAG(`${j}-01-01`),
    e = TAG(`${+j + 1}-01-01`);
  return Math.min(1, Math.max(0, (e - TAG(d)) / (e - a)));
};
// Bestand einer Aktie, mit „vor“ nur aus Käufen und Verkäufen vor diesem Tag.
// Mit „jahr“ kommen sz und cz dazu, Stück und Kaufwert im Schnitt dieses Jahres: Was im Jahr gekauft oder verkauft wurde, zählt nur für seine Tage im Depot.
function pos(id, vor, jahr) {
  // alles andere als ein Tag (etwa der Zähler aus .map) gilt als „ohne Grenze“
  if (typeof vor !== 'string') vor = '9';
  const jz = +jahr > 1900 ? +jahr : 0;
  // s Stück, c Kaufwert der noch vorhandenen Stücke zum Durchschnittskurs
  const l = K.filter((x) => x.w === id && x.d < vor);
  let s = 0,
    c = 0,
    sz = 0,
    cz = 0;
  for (const k of inReihe(l)) {
    const t = jz ? restJahr(k.d, jz) : 1;
    if (k.art === 'v') {
      const je = s > 0 ? c / s : 0,
        rest = s > 0 ? Math.max(0, 1 - k.s / s) : 0;
      c *= rest;
      s -= k.s;
      sz -= k.s * t;
      cz -= je * k.s * t;
    } else {
      s += k.s;
      c += k.s * k.k;
      sz += k.s * t;
      cz += k.s * k.k * t;
    }
  }
  const w = holeWert(id);
  return { s, c, sz, cz, v: s * w.kurs, w, ohne: !herkunft(id) && l.some((k) => !(k.k > 0)) };
}
// Fehlt der Kurs zu einer dieser Positionen, wäre der Depotwert zu klein und die Rendite zu hoch
const kursLuecke = (l) => l.some((p) => p.s > 0 && !(p.v > 0));
// Bestand und Wert am Ende eines Jahres, ab dem laufenden Jahr der von heute.
// vz ist der Wert der Stücke im Jahresschnitt (sz). An ihm und an cz wird die Dividende des Jahres gemessen, damit Zähler und Nenner zusammenpassen.
function posEnde(id, j) {
  const p = j >= DIESES ? pos(id, '9', j) : pos(id, `${+j + 1}-01-01`, j),
    v = j >= DIESES ? p.v : p.s * kursJahr(p.w, j);
  return { ...p, v, vz: p.s > 0 ? (v * p.sz) / p.s : 0 };
}
// Liegt der Jahresschnitt spürbar neben dem Bestand am Jahresende? Dann erklärt die Ansicht, womit sie rechnet.
const anteilig = (p) => p.s > 0 && Math.abs(p.sz / p.s - 1) > 0.005;
const schnittWort = (p) => `im Jahresschnitt ${de(p.sz, stellen(p.sz))} Stück`;

const bnWort = () => (S.netto ? 'netto' : 'brutto');
// Steuern auf Verkäufe, wie die Bank rechnet: zuerst gekaufte Stücke gelten zuerst als verkauft, Gebühren mindern den Gewinn.
// Verluste zählen im selben Jahr auch rückwirkend, der Rest geht ins nächste Jahr: aus Aktien nur gegen Gewinne aus Aktien, aus Fonds gegen beides. Mit Dividenden werden sie nicht verrechnet.
// Vom Pauschbetrag gilt nur, was die Dividenden des Jahres übrig lassen. Werte ohne Kaufkurs bleiben außen vor.
function verkaufSteuern(A) {
  const ohne = new Set(K.filter((k) => !(k.k > 0) && !herkunft(k.w)).map((k) => k.w)),
    lager = {},
    r = [];
  for (const k of inReihe(K.filter((k) => !ohne.has(k.w)))) {
    const l = (lager[k.w] ??= []);
    if (k.art !== 'v') {
      l.push({ s: k.s, k: k.k + (k.g || 0) / k.s });
      continue;
    }
    let offen = k.s,
      kosten = 0;
    while (offen > 1e-9 && l.length) {
      const n = Math.min(offen, l[0].s);
      kosten += n * l[0].k;
      offen -= n;
      l[0].s -= n;
      if (l[0].s < 1e-9) l.shift();
    }
    r.push({ id: k.w, d: k.d, gewinn: (k.s - offen) * k.k - (k.g || 0) - kosten });
  }
  const topf = { a: 0, f: 0 };
  let jahr = '',
    frei = 0,
    bisher = 0;
  for (const v of r) {
    const j = v.d.slice(0, 4),
      tf = holeWert(v.id)?.tf || 0;
    if (j !== jahr) {
      // Gewinne des alten Jahres sind versteuert, nur Verluste gehen mit
      topf.f = Math.min(0, topf.f + Math.max(0, topf.a));
      topf.a = Math.min(0, topf.a);
      frei = Math.max(0, pauschbetrag(j) - sum(imJahr(A, j), 'frei'));
      jahr = j;
      bisher = 0;
    }
    topf[tf ? 'f' : 'a'] += v.gewinn * (1 - tf);
    const steuer = (Math.max(0, Math.max(0, topf.a) + topf.f - frei) * (1.055 + E.ki)) / (4 + E.ki);
    v.steuer = steuer - bisher;
    bisher = steuer;
  }
  return r;
}
// Was alle Renditen brauchen: sämtliche Zahlungen seit dem ersten Kauf und, wenn „Netto“ gewählt ist, die Steuern auf Verkäufe
const grundlage = () => {
  const A = alle();
  return { A, steuern: S.netto ? verkaufSteuern(A) : [] };
};
// Käufe, Verkäufe, Dividenden und Verkaufssteuern dieser Aktien zusammengezählt
function bilanz(l, G) {
  const summe = (v) =>
      K.filter((k) => l.includes(k.w) && (k.art === 'v') === v).reduce((a, k) => a + Math.abs(konto(k)), 0),
    ein = summe(false),
    erloes = summe(true),
    v = l.reduce((a, id) => a + pos(id).v, 0),
    kurs = v + erloes - ein,
    div = sum(
      G.A.filter((z) => l.includes(z.id) && z.st === 'paid'),
      bnWort(),
    ),
    st = sum(
      G.steuern.filter((x) => l.includes(x.id)),
      'steuer',
    );
  return { ein, erloes, v, kurs, div, st, ges: kurs + div - st };
}
// Total Return: Kursgewinn plus gezahlte Dividenden, seit Kauf ('k') oder in einem Jahr ('j'). Netto gehen Steuern auf Dividenden und auf Verkäufe ab.
// Gibt null zurück, wenn Kaufkurs oder Vorjahreskurs fehlen.
function ertrag(id, art, G = grundlage()) {
  const p = pos(id),
    w = p.w;
  if (art !== 'j') {
    if (p.ohne || herkunft(id)) return null;
    const b = bilanz(mitAbspaltungen([id]), G);
    return b.ein > 0 ? { id, w, ...b, pz: b.ges / b.ein } : null;
  }
  // Ein Jahr: was damals schon da war zum Vorjahreskurs, dazu die Käufe seitdem zum Kaufpreis. So zählen nur Kursgewinne und Dividenden, die wirklich angefallen sind.
  // Seitdem verkaufte Aktien zählen bis zum Verkauf mit. Sie haben meist keinen Vorjahreskurs mehr, dann wird er aus den bekannten Kursen geschätzt.
  const ab = vorEinemJahr(heute),
    neu = K.filter((k) => k.w === id && k.d > ab),
    summe = (l) => l.reduce((a, k) => a + Math.abs(konto(k)), 0),
    davor = p.s - neu.reduce((a, k) => a + (k.art === 'v' ? -k.s : k.s), 0),
    s0 = davor > 1e-9 ? davor : 0,
    alt = s0 ? w.alt || (p.s > 0 ? 0 : kursUm(id, ab)) : 0,
    start = s0 * alt,
    zukauf = summe(neu.filter((k) => k.art !== 'v')),
    erloes = summe(neu.filter((k) => k.art === 'v')),
    ein = start + zukauf;
  if (!(ein > 0) || (s0 && !alt) || neu.some((k) => !(k.k > 0))) return null;
  const kurs = p.v + erloes - ein,
    div = sum(
      G.A.filter((z) => z.id === id && z.pay > ab && z.st === 'paid'),
      bnWort(),
    ),
    st = sum(
      G.steuern.filter((x) => x.id === id && x.d > ab),
      'steuer',
    ),
    ges = kurs + div - st;
  return {
    id,
    w,
    v: p.v,
    start,
    zukauf,
    ein,
    erloes,
    kurs,
    div,
    st,
    ges,
    pz: ges / ein,
    gesch: !!s0 && !w.alt && !tageskurse(w).length,
  };
}
// Steuer und Gewinn, wie die Bank sie rechnet, wenn alle Stücke dieser Aktien heute zum letzten Kurs weggehen. K bleibt, wie es ist.
function probeSteuer(da, G) {
  const weg = da.map((i) => ({ id: `probe-${i}`, w: i, s: bestand(i), k: holeWert(i).kurs, g: 0, d: heute, art: 'v' })),
    vorher = verkaufSteuern(G.A),
    danach = mitK([...K, ...weg], () => verkaufSteuern(alle())),
    mehr = (q) => sum(danach, q) - sum(vorher, q);
  return { steuer: mehr('steuer'), gewinn: mehr('gewinn') };
}
// Dividenden, die dir schon sicher sind: Das Geld kommt erst noch, der Kurs ist aber schon um sie gefallen.
// Ist der letzte Kurs älter als der Ex-Tag, steckt die Dividende noch in ihm und zählt nicht extra.
const zugesagt = (l, G) =>
  sum(G.A.filter((z) => l.includes(z.id) && z.ex <= (holeWert(z.id).tag || heute) && z.st !== 'paid'));
// Gedachter Verkauf: alle Stücke dieser Aktie und ihrer Abspaltungen gehen heute zum letzten Kurs weg.
// Die Steuer ist das, was über alle Verkäufe dazukommt. So zählen der restliche Pauschbetrag und die Verluste wie bei einem echten Verkauf.
// Gibt null zurück, wenn nichts mehr da ist oder Kaufkurs oder Kurs fehlen.
function probeVerkauf(id, G = grundlage()) {
  const da = mitAbspaltungen([id]).filter((i) => bestand(i) > 0),
    e = ertrag(id, 'k', G);
  if (!e || !da.length || da.some((i) => !(holeWert(i).kurs > 0))) return null;
  const { steuer, gewinn } = probeSteuer(da, G),
    offen = zugesagt(mitAbspaltungen([id]), G),
    ges = e.ges - steuer + offen;
  return {
    e,
    da,
    erloes: e.v,
    steuer,
    offen,
    gewinn,
    ges,
    pz: ges / e.ein,
    pa: zuKurz([id]) ? null : zinsfuss([...fluss([id], G), [TAG(heute), e.v - steuer + offen]]),
  };
}
// Kurs in Euro an einem früheren Tag: der Schlusskurs, und ohne Tageskurse geschätzt zwischen den bekannten Punkten: Jahresendkurse, eigene Käufe und Verkäufe, letzter Kurs.
// 0, wenn der Tag mehr als einen Monat vor dem ersten oder nach dem letzten Punkt liegt.
function kursUm(id, tag) {
  const w = holeWert(id),
    t = TAG(tag),
    genau = tageskurse(w);
  if (genau.length && t >= genau[0][0] && t <= genau.at(-1)[0] + 7) return standAm(genau, t);
  const P = [
    ...Object.entries(w.je || {}).map(([j, k]) => [TAG(`${j}-12-31`), k]),
    ...K.filter((k) => k.w === id).map((k) => [TAG(k.d), k.k]),
    ...(w.tag ? [[TAG(w.tag), w.kurs]] : []),
  ]
    .filter((p) => p[1] > 0)
    .sort((a, b) => a[0] - b[0]);
  if (!P.length) return 0;
  const [erster, letzter] = [P[0], P.at(-1)];
  if (t <= erster[0]) return erster[0] - t > 31 ? 0 : erster[1];
  if (t >= letzter[0]) return t - letzter[0] > 31 ? 0 : letzter[1];
  return standAm(P, t);
}
// Aktien, die in den letzten zwölf Monaten im Depot waren: die heutigen und die seitdem verkauften
const imLetztenJahr = () => {
  const ab = vorEinemJahr(heute);
  return ids().filter((id) => bestand(id) > 0 || K.some((k) => k.w === id && k.d > ab));
};
// Summe über das Depot ('k'), die letzten zwölf Monate ('j'), die ganz verkauften Werte ('v') oder alles zusammen ('g')
function ertraege(art, G = grundlage()) {
  const l = [],
    ohne = [];
  for (const id of art === 'v' ? verkauft() : art === 'g' ? ids() : art === 'j' ? imLetztenJahr() : aktiv()) {
    const e = ertrag(id, art, G);
    if (e) l.push(e);
    else if (art === 'j' || !herkunft(id)) ohne.push(holeWert(id).n);
  }
  l.sort((a, b) => b.ges - a.ges);
  const g = {
    l,
    ohne,
    // Aktien, deren Kurs vor einem Jahr nur geschätzt ist
    gesch: l.filter((e) => e.gesch).map((e) => e.w.n),
    pa:
      art === 'j'
        ? null
        : proJahr(
            l.map((e) => e.id),
            G,
          ),
  };
  for (const q of ['v', 'start', 'zukauf', 'ein', 'erloes', 'kurs', 'div', 'st', 'ges'])
    g[q] = l.reduce((a, e) => a + (e[q] || 0), 0);
  g.pz = g.ein ? g.ges / g.ein : null;
  return g;
}
// Rendite pro Jahr: der Zinssatz, mit dem alle Käufe, Verkäufe und Dividenden den heutigen Wert ergeben (interner Zinsfuß)
function zinsfuss(F) {
  if (!F.some((f) => f[1] < 0) || !F.some((f) => f[1] > 0)) return null;
  const t0 = Math.min(...F.map((f) => f[0])),
    L = F.map(([t, b]) => [(t - t0) / 365, b]),
    wert = (z) => {
      const q = -Math.log(1 + z);
      let a = 0;
      for (const [t, b] of L) a += b * Math.exp(q * t);
      return a;
    };
  let u = -0.99,
    o = 10;
  const links = wert(u);
  if (links * wert(o) > 0) return null;
  while (o - u > 1e-10) {
    const m = (u + o) / 2;
    if (links * wert(m) <= 0) o = m;
    else u = m;
  }
  return (u + o) / 2;
}
const ersterKauf = (l) =>
  K.filter((k) => l.includes(k.w) && k.art !== 'v')
    .map((k) => k.d)
    .sort()[0];
// Alle Ein- und Auszahlungen: Käufe, Verkäufe, gezahlte Dividenden, netto auch die Steuern auf Verkäufe
const fluss = (aktien, G, l = mitAbspaltungen(aktien)) => [
  ...K.filter((k) => l.includes(k.w)).map((k) => [TAG(k.d), konto(k)]),
  ...G.steuern.filter((v) => l.includes(v.id)).map((v) => [TAG(v.d), -v.steuer]),
  ...G.A.filter((z) => l.includes(z.id) && z.st === 'paid').map((z) => [TAG(z.pay), z.v]),
];
// Wie lange die Aktien im Depot waren, in Jahren. „schnitt“ ist die Zeit, die ein Euro Kaufwert im Schnitt angelegt war: Spätere Käufe und Teilverkäufe verkürzen sie.
function haltedauer(l) {
  let gehalten = 0,
    ein = 0,
    geldzeit = 0;
  for (const id of l) {
    let s = 0,
      c = 0,
      seit = 0;
    const bis = (t) => {
      if (s > 1e-9) {
        gehalten += t - seit;
        geldzeit += c * (t - seit);
      }
      seit = t;
    };
    for (const k of inReihe(K.filter((x) => x.w === id))) {
      bis(TAG(k.d));
      if (k.art === 'v') c *= s > 0 ? Math.max(0, 1 - k.s / s) : 0;
      else {
        c += k.s * k.k;
        ein += k.s * k.k;
      }
      s += k.art === 'v' ? -k.s : k.s;
    }
    bis(TAG(heute));
  }
  // bei mehreren Aktien zählt die Zeit seit dem ersten Kauf
  if (l.length > 1) gehalten = TAG(heute) - TAG(ersterKauf(l));
  return { jahre: gehalten / 365.25, schnitt: ein ? geldzeit / ein / 365.25 : 0 };
}
const jahreWort = (j) => {
  const m = Math.max(1, Math.round(j * 12));
  return j < 1 ? `${m} ${m === 1 ? 'Monat' : 'Monate'}` : `${de(j, 1)} Jahre`;
};
const dauerWort = (l) => {
  const d = haltedauer(l);
  return `${jahreWort(d.jahre)} ${l.length > 1 ? 'seit dem ersten Kauf' : 'gehalten'}${d.schnitt > 0 && d.jahre - d.schnitt >= 0.2 ? `, Geld im Schnitt ${d.schnitt < 1 ? jahreWort(d.schnitt) : de(d.schnitt, 1)}` : ''}`;
};
// unter einem Jahr wäre die Hochrechnung irreführend
const zuKurz = (l) => !l.length || haltedauer(l).jahre * 365.25 < 365;
const proJahr = (l, G = grundlage()) =>
  zuKurz(l) ? null : zinsfuss([...fluss(l, G), [TAG(heute), mitAbspaltungen(l).reduce((a, id) => a + pos(id).v, 0)]]);
// Erster Tag, an dem mehr verkauft als gekauft wäre, sonst undefined
const zuVielVerkauft = (l, id) => {
  let s = 0;
  return inReihe(l.filter((k) => k.w === id)).find((k) => (s += k.art === 'v' ? -k.s : k.s) < -1e-9)?.d;
};
const angenommen = (id) => K.some((k) => (!id || k.w === id) && k.an);

const gruppe = (w, art) =>
  art === 'n'
    ? w.n
    : art === 'w'
      ? { Pence: 'Britisches Pfund', $: 'US-Dollar', '€': 'Euro' }[w.u || '€']
      : w.b || 'Sonstige';

// Kurs, an dem die Dividende eines Jahres gemessen wird: Jahresendkurs, ab dem laufenden Jahr der heutige.
// In den ersten Januartagen gibt es noch keinen neuen Kurs, dann ist der letzte zugleich der Jahresendkurs
const kursJahr = (w, j) => (j >= DIESES || w.tag?.startsWith(j) ? w.kurs : w.je?.[j] || 0);
const anzahl = (s) => de(s, s % 1 ? 2 : 0),
  stk = (p) => anzahl(p.s) + ' Stück';
