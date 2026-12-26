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
function termine(id) {
  const w = holeWert(id);
  if (!w) return [];
  if (w.z)
    return w.z
      .filter((z) => !(w.ab && E.ueb && z[1] >= w.ab))
      .map(([ex, pay, p, s, u]) => ({ ex, pay, p, dps: p * FX[u || w.u], s, u: u || w.u }));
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
function alle() {
  const r = [];
  for (const id of ids())
    for (const t of termine(id)) {
      const s = bestand(id, t.ex);
      if (s > 0 && t.pay >= J0 + '') r.push({ ...t, id, s_: s, st: status(t), brutto: s * t.dps });
    }
  r.sort((a, b) => (a.pay < b.pay ? -1 : 1));
  // Bei Fonds bleibt zuerst die Teilfreistellung außen vor. Dann der Freibetrag, dann 25 % mit Anrechnung der Quellensteuer (Überhang bleibt im Jahrestopf), Soli und Kirchensteuer darauf
  const rest = {},
    topf = {};
  for (const z of r) {
    const j = z.pay.slice(0, 4);
    rest[j] ??= E.frei;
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

// Total Return vor Steuern: Kursgewinn plus gezahlte Dividenden, seit Kauf ('k') oder in einem Jahr ('j').
// Gibt null zurück, wenn Kaufkurs oder Vorjahreskurs fehlen.
const vorEinemJahr = () => +heute.slice(0, 4) - 1 + heute.slice(4);
function ertrag(id, art, A = alle()) {
  const p = pos(id),
    w = p.w;
  let ein, kurs, div, erloes;
  if (art === 'j') {
    if (!w.alt || !(p.s > 0)) return null;
    ein = p.s * w.alt;
    kurs = p.v - ein;
    div =
      p.s *
      termine(id)
        .filter((t) => t.pay > vorEinemJahr() && t.pay <= heute)
        .reduce((a, t) => a + t.dps, 0);
  } else {
    if (p.ohne) return null;
    const l = (v) => K.filter((k) => k.w === id && (k.art === 'v') === v);
    ein = l(false).reduce((a, k) => a + k.s * k.k + (k.g || 0), 0);
    erloes = l(true).reduce((a, k) => a + k.s * k.k - (k.g || 0), 0);
    if (!(ein > 0)) return null;
    kurs = p.v + erloes - ein;
    div = sum(
      A.filter((z) => z.id === id && z.st === 'paid'),
      'brutto',
    );
  }
  return { id, w, v: p.v, ein, erloes, kurs, div, ges: kurs + div, pz: (kurs + div) / ein };
}
// Summe über das Depot ('k', 'j') oder über die ganz verkauften Werte ('v')
function ertraege(art) {
  const A = alle(),
    l = [],
    ohne = [];
  for (const id of art === 'v' ? verkauft() : aktiv()) {
    const e = ertrag(id, art, A);
    if (e) l.push(e);
    else ohne.push(holeWert(id).n);
  }
  l.sort((a, b) => b.ges - a.ges);
  const g = { v: sum(l, 'v'), ein: sum(l, 'ein'), kurs: sum(l, 'kurs'), div: sum(l, 'div'), ges: sum(l, 'ges') };
  g.erloes = l.reduce((a, e) => a + (e.erloes || 0), 0);
  return { ...g, pz: g.ein ? g.ges / g.ein : null, l, ohne };
}
const vorJ0 = (id) => K.some((k) => (!id || k.w === id) && k.d < J0 + '');

const gruppe = (w, art) =>
  art === 'n'
    ? w.n
    : art === 'w'
      ? { Pence: 'Britisches Pfund', $: 'US-Dollar', '€': 'Euro' }[w.u || '€']
      : w.b || 'Sonstige';

const stk = (p) => de(p.s, p.s % 1 ? 2 : 0) + ' Stück';
