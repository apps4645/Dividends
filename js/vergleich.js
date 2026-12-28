'use strict';
// Vergleich des Depots mit Indizes, geldgewichtet und zeitgewichtet, auf Wunsch heute verkauft und versteuert.
// Als Einsatz zählt nur neues Geld von außen. Dividenden und Verkaufserlöse bleiben im Depot und bezahlen die nächsten Käufe.

// Trennt die Zahlungen F aus fluss() in neues Geld und Umschichten: Käufe zahlt zuerst der Topf aus Dividenden und Verkäufen, nur der Rest ist neu.
// N sind die Einzahlungen [Tag, −Betrag], topf ist, was noch nicht wieder angelegt ist, eigen die Summe des neuen Geldes.
function neuesGeld(F) {
  const je = new Map(),
    N = [];
  let topf = 0;
  for (const [t, b] of F) je.set(t, (je.get(t) || 0) + b);
  for (const [t, b] of [...je].sort((a, b) => a[0] - b[0])) {
    topf += b;
    if (topf < -1e-9) {
      N.push([t, topf]);
      topf = 0;
    }
  }
  return { N, topf, eigen: -N.reduce((a, f) => a + f[1], 0) };
}

// ---- Ein ETF auf den Index mit seinen Steuern ----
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
// Das neue Geld N in einem thesaurierenden ETF, brutto ohne Steuern. Netto kommt jeden Januar die Steuer auf die Vorabpauschale des Vorjahres
// dazu, bezahlt mit Anteilen des ETFs, die ältesten zuerst. Beim Verkauf wird sie angerechnet.
// v Wert heute, steuer beim Verkauf heute, bisher Steuern davor, bleibt der Anteil des ETFs, den die Steuern bis heute übrig ließen, je Jahr.
// Gibt null zurück, wenn Kurse fehlen.
function indexLauf(x, N, netto) {
  const am = (tag) => standAm(x.l, TAG(tag)),
    jetzt = x.l.at(-1)[1],
    konto = steuerkonto(),
    bleibt = {},
    // Anteile: s Stück, k Kaufkurs, vp schon versteuerte Vorabpauschale je Stück
    lose = [];
  let bisher = 0;
  if (!N.length || N.some(([t]) => standAm(x.l, t) === null)) return null;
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
    // verkauft so viele Stück, dass nach Steuern der Betrag „netto“ übrig ist
    verkaufe = (p, netto) => {
      let unten = 0,
        oben = sum(lose, 's');
      for (let i = 0; i < 60; i++) {
        const m = (unten + oben) / 2;
        if (m * p - konto.probe(gewinn(m, p)) < netto) unten = m;
        else oben = m;
      }
      bisher += konto.buche(gewinn(oben, p));
      for (let u = oben; u > 0 && lose.length;) {
        const n = Math.min(u, lose[0].s);
        lose[0].s -= n;
        u -= n;
        if (lose[0].s <= 1e-9) lose.shift();
      }
    },
    // Vorabpauschale des Jahres j: im Kaufjahr ein Zwölftel weniger je vollem Monat vor dem Kauf, höchstens der Wertzuwachs des Jahres
    vorab = (j) => {
      const [a, e] = [am(`${j}-01-01`), am(`${j}-12-31`)],
        voll = a && e ? Math.max(0, Math.min(e - a, (a * 0.7 * (BASISZINS[j] || 0)) / 100)) : 0,
        s = sum(lose, 's');
      let ertrag = 0;
      konto.ab(String(j + 1));
      for (const q of lose) {
        const vp = q.d.startsWith(j) ? (voll * (13 - q.d.slice(5, 7))) / 12 : voll;
        q.vp += vp;
        ertrag += q.s * vp * (1 - TEILFREI);
      }
      const st = konto.buche(ertrag);
      bisher += st;
      if (st > 0) verkaufe(am(`${j + 1}-01-02`) ?? jetzt, st);
      if (s > 0) bleibt[j + 1] = sum(lose, 's') / s;
    };
  let jahr = +TAGNAME(N[0][0]).slice(0, 4);
  // schließt alle Jahre ab, deren Vorabpauschale bis zum Tag d fällig war
  const bis = (d) => {
    for (; netto && `${jahr + 1}-01-02` <= d; jahr++) vorab(jahr);
    konto.ab(d.slice(0, 4));
  };
  for (const [t, b] of N) {
    const d = TAGNAME(t),
      p = standAm(x.l, t);
    bis(d);
    lose.push({ s: -b / p, k: p, vp: 0, d });
  }
  bis(heute);
  const s = sum(lose, 's');
  return { v: s * jetzt, steuer: netto ? konto.buche(gewinn(s, jetzt)) : 0, bisher, bleibt };
}

// ---- Zeitgewichtet ----
// Schlusskurse einer Aktie Tag für Tag. Fehlen sie, bleiben eigene Käufe und Verkäufe, Jahresenden, vor einem Jahr und heute, und dazwischen wird geschätzt.
function kursreihe(id) {
  const w = holeWert(id),
    genau = tageskurse(w),
    p = {};
  if (genau.length) {
    const t = TAG(w.tag || heute);
    return stufen([...genau.filter(([d]) => !(w.kurs > 0) || d < t), ...(w.kurs > 0 ? [[t, w.kurs]] : [])]);
  }
  for (const [j, k] of Object.entries(w.je || {})) if (k > 0) p[`${j}-12-31`] = k;
  if (w.alt > 0) p[vorEinemJahr(heute)] = w.alt;
  for (const [t, k] of w.einzel || []) p[TAGNAME(t)] = k;
  for (const k of K) if (k.w === id && k.k > 0) p[k.d] = k.k;
  if (w.kurs > 0) p[w.tag || heute] = p[heute] = w.kurs;
  return Object.entries(p)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([d, k]) => [TAG(d), k]);
}
// Rendite der Aktien l nach dem Tag „von“, je Jahr als Faktor. Vor jedem Kauf und Verkauf wird abgerechnet, so zählt nicht, wann wie viel Geld da war.
// Eine Dividende zählt am Ex-Tag, eine Steuer auf Verkäufe am Verkaufstag. Gibt null zurück, wenn von einer Aktie kein Kurs bekannt ist.
function zeitDepot(l, G, von) {
  const alle = mitAbspaltungen(l),
    R = Object.fromEntries(alle.map((i) => [i, kursreihe(i)])),
    kurs = (i, t) => standAm(R[i], t) ?? R[i][0][1],
    handel = K.filter((k) => alle.includes(k.w)),
    div = G.A.filter((z) => alle.includes(z.id) && z.ex > von && z.ex <= (holeWert(z.id).tag || heute)),
    steuern = G.steuern.filter((q) => alle.includes(q.id) && q.d > von);
  if (alle.some((i) => !R[i].length && handel.some((k) => k.w === i))) return null;
  const tage = new Set([...handel.map((k) => k.d), ...div.map((z) => z.ex), ...steuern.map((q) => q.d), heute]);
  for (let j = +von.slice(0, 4); j < DIESES; j++) tage.add(`${j}-12-31`);
  const s = {},
    je = {},
    buche = (k) => (s[k.w] = (s[k.w] || 0) + (k.art === 'v' ? -k.s : k.s)),
    wert = (t) => Object.entries(s).reduce((a, [i, n]) => a + (n > 1e-9 ? n * kurs(i, t) : 0), 0);
  handel.filter((k) => k.d <= von).forEach(buche);
  let davor = wert(TAG(von));
  for (const d of [...tage].filter((d) => d > von && d <= heute).sort()) {
    const t = TAG(d),
      neu = handel.filter((k) => k.d === d),
      ertrag =
        sum(div.filter((z) => z.ex === d)) -
        sum(
          steuern.filter((q) => q.d === d),
          'steuer',
        ) +
        // Abspaltungen kosten nichts, ihr Wert ist Ertrag
        neu.reduce((a, k) => a + (k.art !== 'v' && !(k.k > 0) ? k.s * kurs(k.w, t) : 0), 0),
      j = +d.slice(0, 4);
    const vorher = wert(t) + ertrag;
    if (davor > 0) je[j] = ((je[j] || 1) * vorher) / davor;
    // Gehandelt wird selten genau zum Schlusskurs. Der Unterschied am selben Tag gehört zur Rendite.
    const bezahlt = neu.filter((k) => k.k > 0),
      basis = vorher + bezahlt.reduce((a, k) => a + (k.art === 'v' ? 0 : k.s * k.k), 0),
      amTag = bezahlt.reduce((a, k) => a + (kurs(k.w, t) - k.k) * k.s * (k.art === 'v' ? -1 : 1), 0);
    if (basis > 0) je[j] = ((je[j] || 1) * (basis + amTag)) / basis;
    neu.forEach(buche);
    davor = wert(t);
  }
  return je;
}
// Aktien aus dem Depot, von denen keine Tageskurse da sind
const ohneTageskurse = () =>
  [...new Set(K.map((k) => k.w))].filter((i) => !tageskurse(holeWert(i)).length).map((i) => holeWert(i).n);
// Kursverlauf des Index je Jahr als Faktor, abzüglich der Steuern aus indexLauf()
function zeitIndex(x, von, bleibt) {
  const [bis] = x.l.at(-1),
    je = {};
  let t = TAG(von);
  for (let j = +von.slice(0, 4); t < bis; j++) {
    const ende = Math.min(bis, TAG(`${j}-12-31`));
    if (ende > t) je[j] = (standAm(x.l, ende) / standAm(x.l, t)) * (bleibt[j] ?? 1);
    t = ende;
    if (j > DIESES) break;
  }
  return je;
}

// Depot und Indizes seit dem ersten Kauf ('g') oder in einem Jahr ('j'). Der erste Eintrag ist das Depot, ohne passende Indexkurse ist die Liste leer.
// Je Eintrag: eigen neues Geld von außen, v Wert heute, ges Gewinn, geld und zeit Rendite pro Jahr nach beiden Methoden, je zeitgewichtet je Jahr, N die Einzahlungen.
// Netto und seit dem ersten Kauf dazu „verkauft“: dasselbe, wenn heute alles verkauft und versteuert würde. steuer, offen schon sichere Dividenden, rest Auszahlung.
function indexVergleich(art, G = grundlage()) {
  const tg = ertraege(art, G),
    l = tg.l.map((e) => e.id);
  if (!l.length || !(tg.ein > 0)) return [];
  const j = art === 'j',
    ab = j ? vorEinemJahr(heute) : TAGNAME(TAG(ersterKauf(l)) - 1),
    F = j ? fluss(l, G, l).filter(([t]) => t > TAG(ab)) : fluss(l, G),
    geld = neuesGeld(j ? [[TAG(ab), -tg.start], ...F] : F),
    kurz = !j && zuKurz(l),
    da = mitAbspaltungen(l).filter((i) => bestand(i) > 0),
    verkaufbar = S.netto && !j && da.length > 0 && da.every((i) => holeWert(i).kurs > 0),
    proJahrAus = (je, tage, faktor = 1) =>
      je && !kurz
        ? Math.pow(
            Object.values(je).reduce((a, f) => a * f, faktor),
            365 / tage,
          ) - 1
        : null,
    eintrag = (q, N, ende, tage) => ({
      ...q,
      eigen: geld.eigen,
      N,
      ges: q.v - geld.eigen,
      geld: kurz ? null : zinsfuss([...N, [ende, q.v]]),
      zeit: proJahrAus(q.je, tage),
      verkauft: q.verkauft && {
        ...q.verkauft,
        ges: q.verkauft.rest - geld.eigen,
        pz: (q.verkauft.rest - geld.eigen) / geld.eigen,
        geld: kurz ? null : zinsfuss([...N, [ende, q.verkauft.rest]]),
        zeit: proJahrAus(q.je, tage, q.verkauft.faktor),
      },
    }),
    X = INDEX.map((x) => {
      // ein Jahr zurück ab dem letzten Kurs, damit auch bei veralteten Kursen ein ganzes Jahr verglichen wird
      const [bis] = x.l.at(-1),
        start = j ? vorEinemJahr(TAGNAME(bis)) : ersterKauf(l),
        N = j ? geld.N.map((f, i) => (i ? f : [TAG(start), f[1]])) : geld.N,
        q = indexLauf(x, N, S.netto);
      if (!q) return null;
      const rest = q.v - q.steuer;
      return eintrag(
        {
          n: x.n,
          etf: x.etf,
          tag: TAGNAME(bis),
          v: q.v,
          bisher: q.bisher,
          je: zeitIndex(x, start, q.bleibt),
          verkauft: verkaufbar && { steuer: q.steuer, offen: 0, rest, faktor: rest / q.v },
        },
        N,
        j ? bis : TAG(heute),
        bis - TAG(start),
      );
    }).filter(Boolean);
  if (!X.length) return [];
  const verkauf = () => {
    const { steuer } = probeSteuer(da, G),
      offen = zugesagt(mitAbspaltungen(l), G);
    return { steuer, offen, rest: tg.v + geld.topf - steuer + offen, faktor: (tg.v - steuer) / tg.v };
  };
  return [
    eintrag(
      {
        n: 'Dein Depot',
        ich: 1,
        v: tg.v + geld.topf,
        topf: geld.topf,
        je: zeitDepot(l, G, ab),
        verkauft: verkaufbar && verkauf(),
      },
      geld.N,
      TAG(heute),
      TAG(heute) - TAG(ab) - (j ? 0 : 1),
    ),
    ...X,
  ];
}
