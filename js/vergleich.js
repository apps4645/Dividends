'use strict';
// Vergleich des Depots mit Indizes: dasselbe Geld an denselben Tagen, auf Wunsch heute verkauft und versteuert.

// Dasselbe Geld an denselben Tagen in einen Index gesteckt und genauso entnommen: was wäre er heute wert?
// Netto zahlt der Index wie das Depot seine laufenden Steuern: auf Entnahmen und auf die Vorabpauschale. Die Steuer auf den restlichen Kursgewinn fehlt bei beiden.
function vergleich(l, G = grundlage()) {
  const F = fluss(l, G);
  if (!F.length) return [];
  const ab = vorEinemJahr(heute),
    J = ertraege('j', G),
    FJ = fluss(
      J.l.map((e) => e.id),
      G,
      J.l.map((e) => e.id),
    ).filter(([t]) => t > TAG(ab)),
    raus = (l) => l.reduce((a, f) => a + f[1], 0);
  return INDEX.map((x) => {
    const [bis, jetzt] = x.l.at(-1),
      tag = TAGNAME(bis),
      // heutiger Wert, wenn alle Beträge stattdessen in den Index geflossen wären, null ohne Kurse
      endwert = (l) => {
        if (S.netto) return indexVerkauf(x, l)?.v ?? null;
        const st = l.map(([t]) => standAm(x.l, t));
        return st.includes(null) ? null : l.reduce((a, [, b], i) => a - (b * jetzt) / st[i], 0);
      },
      v = endwert(F),
      // ein Jahr zurück ab dem letzten Kurs, damit auch bei veralteten Kursen ein ganzes Jahr verglichen wird
      jahr = [[TAG(vorEinemJahr(tag)), -J.start], ...FJ];
    if (v === null) return null;
    return {
      n: x.n,
      etf: x.etf,
      tag,
      v,
      ges: v + raus(F),
      pa: zuKurz(l) ? null : zinsfuss([...F, [TAG(heute), v]]),
      // erst rechnen, wenn es gebraucht wird
      get jahr() {
        const e = J.ein > 0 ? endwert(jahr) : null;
        return e === null ? null : (e + raus(jahr)) / J.ein;
      },
    };
  }).filter(Boolean);
}

// ---- Heute alles verkauft und versteuert ----
// Basiszins für die Vorabpauschale in Prozent, laut Bundesfinanzministerium, negative zählen als null. Den neuen Wert gibt es jedes Jahr im Januar, gebraucht wird er erst ein Jahr später.
const BASISZINS = {
  2018: 0.87,
  2019: 0.52,
  2020: 0.07,
  2021: 0,
  2022: 0,
  2023: 2.55,
  2024: 2.29,
  2025: 2.53,
  2026: 3.2,
};
// Bei Aktienfonds bleiben 30 % der Erträge steuerfrei
const TEILFREI = 0.3;
// Steuern eines Fonds-Depots: je Jahr ein Pauschbetrag, Verluste gehen ins nächste Jahr mit
function steuerkonto() {
  let jahr = '',
    stand = 0,
    bezahlt = 0;
  const offen = (plus) => (Math.max(0, stand + plus - pauschbetrag(jahr)) * (1.055 + E.ki)) / (4 + E.ki) - bezahlt;
  return {
    ab(j) {
      if (j === jahr) return;
      [jahr, stand, bezahlt] = [j, Math.min(0, stand), 0];
    },
    // Steuer, die ein Ertrag auslösen würde
    probe: offen,
    buche(ertrag) {
      const st = offen(ertrag);
      stand += ertrag;
      bezahlt += st;
      return st;
    },
  };
}
// Ein thesaurierender ETF auf den Index bekommt die Ein- und Auszahlungen F des Depots und wird heute verkauft.
// Für jede Entnahme werden so viele Anteile verkauft, dass nach Steuern derselbe Betrag ankommt, zuerst gekaufte zuerst.
// Dazu kommt jeden Januar die Steuer auf die Vorabpauschale des Vorjahres, bezahlt aus dem ETF. Beim Verkauf wird sie angerechnet.
// Gibt null zurück, wenn Kurse fehlen oder das Geld im Index nicht für alle Entnahmen gereicht hätte.
function indexVerkauf(x, F) {
  const am = (tag) => standAm(x.l, TAG(tag)),
    jetzt = x.l.at(-1)[1],
    konto = steuerkonto(),
    je = new Map(),
    // Anteile: s Stück, k Kaufkurs, vp schon versteuerte Vorabpauschale je Stück
    lose = [];
  let bisher = 0;
  for (const [t, b] of F) je.set(t, (je.get(t) || 0) + b);
  const tage = [...je].sort((a, b) => a[0] - b[0]);
  if (!tage.length || tage.some(([t]) => standAm(x.l, t) === null)) return null;
  // steuerpflichtiger Gewinn, wenn u Stück zum Kurs p weggehen
  const gewinn = (u, p) => {
      let g = 0;
      for (const q of lose) {
        const n = Math.min(u, q.s);
        g += n * (p - q.k - q.vp);
        u -= n;
        if (u <= 0) break;
      }
      return g * (1 - TEILFREI);
    },
    verkaufe = (p, netto) => {
      const bleibt = (u) => u * p - konto.probe(gewinn(u, p));
      let unten = 0,
        oben = sum(lose, 's');
      if (bleibt(oben) < netto) return false;
      for (let i = 0; i < 60; i++) {
        const m = (unten + oben) / 2;
        if (bleibt(m) < netto) unten = m;
        else oben = m;
      }
      bisher += konto.buche(gewinn(oben, p));
      for (let u = oben; u > 0 && lose.length;) {
        const n = Math.min(u, lose[0].s);
        lose[0].s -= n;
        u -= n;
        if (lose[0].s <= 1e-9) lose.shift();
      }
      return true;
    },
    // Vorabpauschale des Jahres j: im Kaufjahr ein Zwölftel weniger je vollem Monat vor dem Kauf, höchstens der Wertzuwachs des Jahres
    vorab = (j) => {
      const [a, e] = [am(`${j}-01-01`), am(`${j}-12-31`)],
        voll = a && e ? Math.max(0, Math.min(e - a, (a * 0.7 * (BASISZINS[j] || 0)) / 100)) : 0;
      let ertrag = 0;
      konto.ab(String(j + 1));
      for (const q of lose) {
        const vp = q.d.startsWith(j) ? (voll * (13 - q.d.slice(5, 7))) / 12 : voll;
        q.vp += vp;
        ertrag += q.s * vp * (1 - TEILFREI);
      }
      const st = konto.buche(ertrag);
      bisher += st;
      return !(st > 0) || verkaufe(am(`${j + 1}-01-02`) ?? jetzt, st);
    };
  let jahr = +TAGNAME(tage[0][0]).slice(0, 4);
  // schließt alle Jahre ab, deren Vorabpauschale bis zum Tag d fällig war
  const bis = (d) => {
    for (; `${jahr + 1}-01-02` <= d; jahr++) if (!vorab(jahr)) return false;
    konto.ab(d.slice(0, 4));
    return true;
  };
  for (const [t, b] of tage) {
    const d = TAGNAME(t),
      p = standAm(x.l, t);
    if (!bis(d)) return null;
    if (b < 0) lose.push({ s: -b / p, k: p, vp: 0, d });
    else if (b > 0 && !verkaufe(p, b)) return null;
  }
  if (!bis(heute)) return null;
  const s = sum(lose, 's'),
    steuer = konto.buche(gewinn(s, jetzt));
  return { v: s * jetzt, steuer, bisher };
}
// Depot und Indizes, heute verkauft und versteuert. tg ist ertraege('g'), G die Grundlage mit Netto.
// Je Eintrag: v Wert vor dem Verkauf, offen schon sichere Dividenden (nur Depot), steuer beim Verkauf, bisher Steuern davor (nur Index), ges Gewinn, pz Gesamtrendite, pa Rendite pro Jahr
function nachVerkauf(tg, G) {
  const l = tg.l.map((e) => e.id),
    da = mitAbspaltungen(l).filter((i) => bestand(i) > 0);
  if (!da.length || da.some((i) => !(holeWert(i).kurs > 0))) return [];
  const F = fluss(l, G),
    raus = F.reduce((a, f) => a + f[1], 0),
    eintrag = (n, q) => {
      const rest = q.v - q.steuer + (q.offen || 0),
        ges = rest + raus;
      return { n, ...q, ges, pz: ges / tg.ein, pa: zuKurz(l) ? null : zinsfuss([...F, [TAG(heute), rest]]) };
    },
    X = INDEX.map((x) => [x, indexVerkauf(x, F)]).filter((q) => q[1]);
  if (!X.length) return [];
  return [
    { ...eintrag('Dein Depot', { v: tg.v, steuer: probeSteuer(da, G).steuer, offen: zugesagt(l, G) }), ich: 1 },
    ...X.map(([x, q]) => eintrag(x.n, q)),
  ];
}
