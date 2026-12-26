'use strict';
// Bestand, Termine und Steuern. Rechnet nur, zeichnet nichts.

// ---- Rechnen ----
const eigen = (k) => ({ n: k.name, kurs: k.kurs || k.k, z: null, dps: k.dps, mon: k.mon || [] });
const holeWert = (id) =>
  WERTE[id] ||
  (() => {
    const k = K.find((x) => x.w === id && x.name);
    return k ? eigen(k) : null;
  })();
const ids = () => [...new Set(K.map((k) => k.w))].filter(holeWert);
const fehlt = () => new Set(K.map((k) => k.w)).size - ids().length;
// Werte, von denen heute noch Aktien im Depot liegen, und solche, die ganz verkauft sind
const aktiv = () => ids().filter((id) => bestand(id) > 0);
const verkauft = () => ids().filter((id) => !(bestand(id) > 0));
// EZB-Jahresdurchschnitt je Euro (Dollar, Pfund) für Jahre vor dem Kalender der App. Ab 2024 gilt der heutige Kurs.
const ALTKURS = {
  2019: [1.1195, 0.87777],
  2020: [1.1422, 0.8897],
  2021: [1.1827, 0.8596],
  2022: [1.053, 0.85276],
  2023: [1.0813, 0.86979],
};
const fxAm = (tag, u) => {
  const a = ALTKURS[tag.slice(0, 4)];
  return a && u === '$' ? 1 / a[0] : a && u === 'Pence' ? 1 / a[1] / 100 : FX[u];
};
function termine(id) {
  const w = holeWert(id);
  if (!w) return [];
  if (w.z)
    return w.z
      .filter((z) => !(w.ab && E.ueb && z[1] >= w.ab))
      .map(([ex, pay, p, s, u]) => ({ ex, pay, p, dps: p * fxAm(pay, u || w.u), s, u: u || w.u }));
  const r = [];
  for (let j = J0; j <= J1; j++)
    for (const m of w.mon) {
      const mm = String(m).padStart(2, '0');
      r.push({ ex: `${j}-${mm}-01`, pay: `${j}-${mm}-15`, dps: w.dps, s: 's' });
    }
  return r;
}
const bestand = (id, tag) =>
  K.filter((k) => k.w === id && (!tag || k.d < tag)).reduce((a, k) => a + (k.art === 'v' ? -k.s : k.s), 0);
const status = (t) => (t.pay <= heute ? 'paid' : t.s ? 'est' : 'ann');
function alle(ab = J0 + '') {
  const r = [];
  for (const id of ids())
    for (const t of termine(id)) {
      const s = bestand(id, t.ex);
      if (s > 0 && t.pay >= ab) r.push({ ...t, id, s_: s, st: status(t), brutto: s * t.dps });
    }
  r.sort((a, b) => (a.pay < b.pay ? -1 : 1));
  // Bei Fonds bleibt zuerst die Teilfreistellung außen vor. Dann der Freibetrag, dann 25 % mit Anrechnung der Quellensteuer (Überhang bleibt im Jahrestopf), Soli und Kirchensteuer darauf
  const rest = {},
    topf = {};
  for (const z of r) {
    const j = z.pay.slice(0, 4);
    // bis 2022 lag der Pauschbetrag bei 801 statt 1.000 Euro
    rest[j] ??= j < '2023' ? E.frei * 0.801 : E.frei;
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
function pos(id) {
  // s Stück, c Kaufpreis mit Gebühren, o ohne Gebühren (so rechnet auch die Bank den Durchschnittskurs)
  let s = 0,
    c = 0,
    o = 0;
  const reihe = (k) => k.d + (k.art === 'v' ? 1 : 0);
  for (const k of K.filter((x) => x.w === id).sort((a, b) => reihe(a).localeCompare(reihe(b)))) {
    if (k.art === 'v') {
      const rest = s > 0 ? Math.max(0, 1 - k.s / s) : 0;
      c *= rest;
      o *= rest;
      s -= k.s;
    } else {
      s += k.s;
      o += k.s * k.k;
      c += k.s * k.k + (k.g || 0);
    }
  }
  const w = holeWert(id);
  return { s, c, o, v: s * w.kurs, w, ohne: K.some((k) => k.w === id && !(k.k > 0)) };
}

// Anteil, der nach Steuern bleibt, wenn „Netto“ gewählt ist. Ohne eigene Zahlungen gilt der Schnitt aller Zahlungen.
const teilNetto = (Z, A) => {
  if (!S.netto) return 1;
  const l = sum(Z, 'brutto') ? Z : A;
  return sum(l, 'brutto') ? sum(l, 'netto') / sum(l, 'brutto') : 1;
};
const bnWort = () => (S.netto ? 'netto' : 'brutto');
// Steuern auf Verkäufe, wie die Bank rechnet: zuerst gekaufte Stücke gelten zuerst als verkauft, Gebühren mindern den Gewinn.
// Verluste aus Aktien zählen nur gegen Gewinne aus Aktien, im selben Jahr auch rückwirkend, der Rest geht ins nächste Jahr. Fonds haben einen eigenen Topf.
// Vom Pauschbetrag gilt nur, was die Dividenden des Jahres übrig lassen. Werte ohne Kaufkurs bleiben außen vor.
function verkaufSteuern(A = alle('2000')) {
  const ohne = new Set(K.filter((k) => !(k.k > 0)).map((k) => k.w)),
    lager = {},
    r = [];
  const reihe = (k) => k.d + (k.art === 'v' ? 1 : 0);
  for (const k of [...K].filter((k) => !ohne.has(k.w)).sort((a, b) => reihe(a).localeCompare(reihe(b)))) {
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
      tf = holeWert(v.id).tf || 0;
    if (j !== jahr) {
      // Gewinne des alten Jahres sind versteuert, nur Verluste gehen mit
      topf.a = Math.min(0, topf.a);
      topf.f = Math.min(0, topf.f);
      frei = Math.max(
        0,
        (j < '2023' ? E.frei * 0.801 : E.frei) -
          sum(
            A.filter((z) => z.pay.startsWith(j)),
            'frei',
          ),
      );
      jahr = j;
      bisher = 0;
    }
    topf[tf ? 'f' : 'a'] += v.gewinn * (1 - tf);
    const steuer = (Math.max(0, Math.max(0, topf.a) + Math.max(0, topf.f) - frei) * (1.055 + E.ki)) / (4 + E.ki);
    v.steuer = steuer - bisher;
    bisher = steuer;
  }
  return r;
}
// Total Return: Kursgewinn plus gezahlte Dividenden, seit Kauf ('k') oder in einem Jahr ('j'). Netto gehen Steuern auf Dividenden und auf Verkäufe ab.
// Gibt null zurück, wenn Kaufkurs oder Vorjahreskurs fehlen.
const vorEinemJahr = () => +heute.slice(0, 4) - 1 + heute.slice(4);
function ertrag(id, art, A = alle('2000')) {
  const p = pos(id),
    w = p.w;
  let ein,
    kurs,
    div,
    erloes,
    st = 0;
  if (art === 'j') {
    if (!w.alt || !(p.s > 0)) return null;
    ein = p.s * w.alt;
    kurs = p.v - ein;
    const jahr = (z) => z.pay > vorEinemJahr() && z.pay <= heute;
    div =
      p.s *
      termine(id)
        .filter(jahr)
        .reduce((a, t) => a + t.dps, 0) *
      teilNetto(
        A.filter((z) => z.id === id && jahr(z)),
        A.filter(jahr),
      );
  } else {
    if (p.ohne) return null;
    const l = (v) => K.filter((k) => k.w === id && (k.art === 'v') === v);
    ein = l(false).reduce((a, k) => a + k.s * k.k + (k.g || 0), 0);
    erloes = l(true).reduce((a, k) => a + k.s * k.k - (k.g || 0), 0);
    if (!(ein > 0)) return null;
    kurs = p.v + erloes - ein;
    div = sum(
      A.filter((z) => z.id === id && z.st === 'paid'),
      bnWort(),
    );
    if (S.netto)
      st = sum(
        verkaufSteuern(A).filter((v) => v.id === id),
        'steuer',
      );
  }
  const ges = kurs + div - st;
  return { id, w, v: p.v, ein, erloes, kurs, div, st, ges, pz: ges / ein };
}
// Summe über das Depot ('k', 'j'), die ganz verkauften Werte ('v') oder alles zusammen ('g')
function ertraege(art) {
  const A = alle('2000'),
    l = [],
    ohne = [];
  for (const id of art === 'v' ? verkauft() : art === 'g' ? ids() : aktiv()) {
    const e = ertrag(id, art, A);
    if (e) l.push(e);
    else ohne.push(holeWert(id).n);
  }
  l.sort((a, b) => b.ges - a.ges);
  const g = {
    v: sum(l, 'v'),
    ein: sum(l, 'ein'),
    kurs: sum(l, 'kurs'),
    div: sum(l, 'div'),
    st: sum(l, 'st'),
    ges: sum(l, 'ges'),
  };
  g.erloes = l.reduce((a, e) => a + (e.erloes || 0), 0);
  return {
    ...g,
    pz: g.ein ? g.ges / g.ein : null,
    l,
    ohne,
    pa:
      art === 'j'
        ? null
        : proJahr(
            l.map((e) => e.id),
            A,
          ),
  };
}
// Rendite pro Jahr: der Zinssatz, mit dem alle Käufe, Verkäufe und Dividenden den heutigen Wert ergeben (interner Zinsfuß)
const TAG = (d) => Date.parse(d + 'T12:00Z') / 864e5;
function zinsfuss(F) {
  const t0 = Math.min(...F.map((f) => f[0])),
    wert = (z) => F.reduce((a, [t, b]) => a + b / Math.pow(1 + z, (t - t0) / 365), 0);
  if (!F.some((f) => f[1] < 0) || !F.some((f) => f[1] > 0)) return null;
  let u = -0.99,
    o = 10;
  if (wert(u) * wert(o) > 0) return null;
  for (let i = 0; i < 100; i++) {
    const m = (u + o) / 2;
    if (wert(u) * wert(m) <= 0) o = m;
    else u = m;
  }
  return (u + o) / 2;
}
const ersterKauf = (l) =>
  K.filter((k) => l.includes(k.w) && k.art !== 'v')
    .map((k) => k.d)
    .sort()[0];
function proJahr(l, A = alle('2000')) {
  // unter einem Jahr wäre die Hochrechnung irreführend
  if (!l.length || TAG(heute) - TAG(ersterKauf(l)) < 365) return null;
  return zinsfuss([
    ...K.filter((k) => l.includes(k.w)).map((k) => [
      TAG(k.d),
      k.art === 'v' ? k.s * k.k - (k.g || 0) : -k.s * k.k - (k.g || 0),
    ]),
    ...(S.netto ? verkaufSteuern(A) : []).filter((v) => l.includes(v.id)).map((v) => [TAG(v.d), -v.steuer]),
    ...A.filter((z) => l.includes(z.id) && z.st === 'paid').map((z) => [TAG(z.pay), z.v]),
    [TAG(heute), l.reduce((a, id) => a + pos(id).v, 0)],
  ]);
}
const angenommen = (id) => K.some((k) => (!id || k.w === id) && k.an);

const gruppe = (w, art) =>
  art === 'n'
    ? w.n
    : art === 'w'
      ? { Pence: 'Britisches Pfund', $: 'US-Dollar', '€': 'Euro' }[w.u || '€']
      : w.b || 'Sonstige';

// Kurs, an dem die Dividende eines Jahres gemessen wird: Jahresendkurs, ab dem laufenden Jahr der heutige
const kursJahr = (w, j) => (j >= +heute.slice(0, 4) ? w.kurs : w.je?.[j] || 0);
const stk = (p) => de(p.s, p.s % 1 ? 2 : 0) + ' Stück';
