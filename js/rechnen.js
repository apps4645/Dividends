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
  // Freibetrag zuerst, dann 25 % mit Anrechnung der Quellensteuer (Überhang bleibt im Jahrestopf), Soli und Kirchensteuer darauf
  const rest = {},
    topf = {};
  for (const z of r) {
    const j = z.pay.slice(0, 4);
    rest[j] ??= E.frei;
    topf[j] ??= 0;
    z.frei = Math.min(rest[j], z.brutto);
    rest[j] -= z.frei;
    const st = z.brutto - z.frei;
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
  let s = 0,
    c = 0;
  for (const k of K.filter((x) => x.w === id).sort((a, b) => (a.d < b.d ? -1 : 1))) {
    if (k.art === 'v') {
      c -= s ? (c / s) * k.s : 0;
      s -= k.s;
    } else {
      s += k.s;
      c += k.s * k.k + (k.g || 0);
    }
  }
  const w = holeWert(id);
  return { s, c, v: s * w.kurs, w, ohne: K.some((k) => k.w === id && !(k.k > 0)) };
}

const gruppe = (w, art) =>
  art === 'n'
    ? w.n
    : art === 'w'
      ? { Pence: 'Britisches Pfund', $: 'US-Dollar', '€': 'Euro' }[w.u || '€']
      : w.b || 'Sonstige';

const stk = (p) => de(p.s, p.s % 1 ? 2 : 0) + ' Stück';
