'use strict';
// Detailfenster zum Depot: Wert, Total Return, Indexvergleich und Kennzahlen.

Object.assign(FENSTER, {
  // Anteil einer Branche oder Währung am Depotwert
  pg: (x, c) => gruppenFenster(x, c, S.dauf, 'v'),
  // Depotwert einer Aktie
  pw(x, { nj, V0, p }) {
    const w = p.w;
    return {
      titel: esc(w.n),
      wert: eur(p.v),
      unter: `${PZ(p.v / V0)} deines Depotwerts`,
      inhalt: zeilen([
        ['Bestand', stk(p)],
        ['Kurs je Aktie', eur(w.kurs)],
        w.u && w.u !== '€' && ['an der Börse', `${de(w.kurs / (FX[w.u] || 1))} ${w.u}`],
        ['Wert', eur(p.v), 1],
        w.alt && ['Kursänderung in einem Jahr', `${VE(p.s * (w.kurs - w.alt))} (${VZ(w.kurs / w.alt - 1)})`],
        [`Dividende ${nj}, brutto`, eur(p.s * p.dn)],
        ['Kaufwert', p.ohne ? 'fehlt noch' : eur(p.c)],
        !p.ohne && ['Gewinn oder Verlust', VE(p.v - p.c, 2), 1],
      ]),
      aktie: x,
    };
  },
  trk: (x, c) => renditeFenster(x, c.p, 'k', 'Total Return'),
  trj: (x, c) => renditeFenster(x, c.p, 'j', 'Total Return'),
  trg: (x, c) => renditeFenster(x, c.p, 'g', 'Gesamtrendite'),
  // Rendite pro Jahr, je Aktie
  trp() {
    const G = grundlage(),
      e = ertraege('g', G);
    return {
      titel: 'Rendite pro Jahr',
      wert: e.pa == null ? '–' : VZ(e.pa),
      unter: `Im Schnitt seit ${dat(ersterKauf(e.l.map((q) => q.id)), 1)}, Dividenden ${bnWort()}`,
      inhalt:
        '<p>So viel Zinsen pro Jahr hätte ein Konto zahlen müssen, damit du mit denselben Ein- und Auszahlungen heute genauso viel hättest. Geld, das erst kurz investiert ist, zählt dabei weniger.</p>' +
        `<p>${dauerWort(e.l.map((q) => q.id))}.</p>` +
        zwischen('Je Aktie') +
        balken(
          e.l
            .map((q) => ({
              n: q.w.n,
              z: (q.v > 0 ? '' : 'verkauft, ') + dauerWort([q.id]),
              v: proJahr([q.id], G),
              id: q.id,
              ziel: zuFenster('trk', q.id),
            }))
            .filter((q) => q.v != null)
            .sort((a, b) => b.v - a.v),
          (v) => VZ(v),
        ) +
        trHinweis('k', e.ohne),
    };
  },
  // Depot gegen Indizes
  vgl() {
    const G = grundlage(),
      e = ertraege('g', G),
      l = e.l.map((q) => q.id),
      X = vergleich(l, G),
      pz = (q) => (q == null ? 'offen' : VZ(q));
    return {
      titel: 'Vergleich mit dem Index',
      wert: pz(e.pa),
      unter: `Dein Depot pro Jahr seit ${dat(ersterKauf(l), 1)}, Dividenden ${bnWort()}`,
      inhalt:
        '<p>Gerechnet ist, was herausgekommen wäre, wenn du jeden Kauf stattdessen in den Index gesteckt und jede Dividende und jeden Verkaufserlös genauso entnommen hättest.</p>' +
        zeilen([
          ['Wert heute', eur(e.v, 0)],
          ['Gewinn', VE(e.ges), 1],
          ['Ein Jahr', pz(ertraege('j', G).pz)],
        ]) +
        X.map(
          (q) =>
            `<div>${zwischen(esc(q.n))}${zeilen([
              ['Pro Jahr', pz(q.pa), 1],
              ['Wert heute', eur(q.v, 0)],
              ['Gewinn', VE(q.ges)],
              [e.ges >= q.ges ? 'Dein Vorsprung' : 'Dein Rückstand', eur(Math.abs(e.ges - q.ges), 0), 1],
              ['Ein Jahr', pz(q.jahr)],
            ])}</div>`,
        ).join('') +
        `<p class="mu">Die Indizes stehen für die ETFs ${X.map((q) => esc(q.etf || q.n)).join(' und ')} in Euro, mit Fondskosten und wieder angelegten Dividenden, Stand ${X[0] ? dat(X[0].tag, 1) : ''}. ${S.netto ? 'Abgezogen sind bei ihnen die Steuern auf Entnahmen und jeden Januar auf die Vorabpauschale. Die Steuer auf den Kursgewinn fehlt noch, bei den Aktien in deinem Depot auch.' : 'Steuern auf ihren Kursgewinn sind nicht abgezogen, bei den Aktien in deinem Depot auch nicht.'}</p>` +
        trHinweis('k', e.ohne),
    };
  },
  // Depot gegen Indizes, beide heute verkauft und versteuert
  vgs() {
    const G = grundlage(),
      e = ertraege('g', G),
      R = nachVerkauf(e, G),
      [ich, ...X] = R,
      pz = (q) => (q == null ? 'offen' : VZ(q)),
      teil = (q) =>
        bloecke(
          [
            ['Wert heute', eur(q.v, 0)],
            [verkaufSteuerWort(q), (q.steuer > 0 ? '− ' : q.steuer < 0 ? '+' : '') + eur(Math.abs(q.steuer), 0)],
            q.offen > 0 && ['Schon sichere Dividenden netto', '+' + eur(q.offen, 0)],
            ['Auszahlung nach Steuern', eur(q.v - q.steuer + (q.offen || 0), 0), 'summe'],
          ],
          [
            ['Gewinn', VE(q.ges), 'farbig'],
            ['Total Return', VZ(q.pz)],
            ['Pro Jahr', pz(q.pa)],
            !q.ich && [
              ich.ges >= q.ges ? 'Dein Vorsprung' : 'Dein Rückstand',
              eur(Math.abs(ich.ges - q.ges), 0),
              'summe',
            ],
          ],
        );
    if (!ich) return { titel: 'Verkauft und versteuert', wert: 'offen', unter: 'Dafür fehlen noch Kurse.', inhalt: '' };
    return {
      titel: 'Verkauft und versteuert',
      wert: pz(ich.pa ?? ich.pz),
      unter: `Dein Depot ${ich.pa == null ? 'insgesamt' : 'pro Jahr'}, wenn du heute alles verkaufst`,
      inhalt:
        teil(ich) +
        X.map((q) => `<div>${zwischen(esc(q.n))}${teil(q)}</div>`).join('') +
        `<p class="mu">Der Total Return misst den Gewinn an allem, was du je für Aktien ausgegeben hast, bei allen gleich.${ich.offen > 0 ? ' ' + SICHER : ''}</p><p class="mu">So ist der Index versteuert: 30 % der Gewinne sind steuerfrei, wie bei jedem Aktien-ETF. Für jede Dividende und jeden Verkauf in deinem Depot werden auch dort Anteile verkauft und versteuert, bis nach Steuern derselbe Betrag herauskommt. Jeden Januar kommt die Steuer auf die Vorabpauschale dazu. Zusammen waren das vor dem Verkauf ${X.map((q) => `${eur(q.bisher, 0)} beim ${esc(q.n)}`).join(' und ')}. Der Pauschbetrag gilt auch dort jedes Jahr, in deinem Depot verbrauchen ihn zuerst die Dividenden.</p>` +
        (e.ohne.length ? `<p class="mu">Nicht dabei: ${e.ohne.map(esc).join(', ')}. Dort fehlt der Kaufkurs.</p>` : ''),
    };
  },
  kgv: (x, c) => kennzahlFenster('kgv', x, c),
  renk: (x, c) => kennzahlFenster('renk', x, c),
  aus: (x, c) => kennzahlFenster('aus', x, c),
  ver: (x, c) => kennzahlFenster('ver', x, c),
});

// Total Return einer Aktie (x) oder einer Gruppe, art wie bei ertraege()
function renditeFenster(x, p, art, name) {
  const j = art === 'j',
    G = grundlage(),
    e = x ? ertrag(x, art, G) : ertraege(art, G),
    titel = p ? esc(p.w.n) : name;
  if (e?.pz == null)
    return {
      titel,
      wert: 'offen',
      unter: `Es fehlt noch der ${j ? 'Vorjahreskurs' : 'Kaufkurs'}.`,
      inhalt: '',
      aktie: x,
    };
  const kt = x && !j ? kursTeile(e) : { erloes: e.erloes, v: e.v, selbst: e.kurs, ab: [] };
  const pa = j ? null : x ? proJahr([x], G) : e.pa,
    anteil = (b) => `<br><span class="mu">${VZ(b / e.ein)}</span>`;
  return {
    titel,
    wert: VZ(e.pz),
    unter: `Total Return ${j ? 'in einem Jahr' : 'seit Kauf'}, Dividenden ${bnWort()}`,
    inhalt:
      bloecke(
        [
          !j && ['Kaufwert', eur(e.ein)],
          j && e.start > 0 && ['Wert vor einem Jahr', eur(e.start)],
          j && e.zukauf > 0 && ['Käufe seitdem', eur(e.zukauf)],
          kt.erloes > 0 && ['Verkaufswert', eur(kt.erloes)],
          kt.v > 0 && ['Wert heute', eur(kt.v)],
        ],
        [
          [gewinnWort(kt.selbst, !x || p.s > 0) + anteil(kt.selbst), VE(kt.selbst, 2), 'farbig'],
          ...kt.ab.map((a) => [`Abspaltung ${esc(a.n)}${anteil(a.kurs)}`, VE(a.kurs, 2), 'farbig']),
          [
            `${j ? 'Dividenden, 12 Monate,' : 'Gezahlte Dividenden'} ${bnWort()}${anteil(e.div)}`,
            VE(e.div, 2),
            'farbig',
          ],
          stReihe(e.st, 2),
          ['Zusammen', VE(e.ges, 2), 'summe'],
        ],
        j ? [] : [['Gesamtrendite', VZ(e.pz)], paReihe(pa, x ? [x] : e.l.map((q) => q.id))],
      ) +
      (x
        ? ''
        : zwischen('Beitrag der Aktien') +
          balken(
            e.l.map((q) => ({
              n: q.w.n,
              z: VZ(q.pz),
              v: q.ges,
              id: q.id,
              ziel: zuFenster(j ? 'trj' : 'trk', q.id),
            })),
            (v) => VE(v),
          )) +
      trHinweis(j ? 'j' : 'k', e.ohne || [], x, x ? (e.gesch ? [e.w.n] : []) : e.gesch),
    aktie: x,
  };
}

// KGV, Dividendenrendite, Ausschüttungsquote oder Kursänderung, je Aktie (x) oder für das Depot.
// Alle vier sind ein Bruch aus Summen über das Depot, deshalb reicht je Kennzahl eine kurze Beschreibung.
const KENNZAHL = {
  kgv: {
    name: () => 'KGV',
    hat: (q) => q.w.gw,
    zahl: (v) => de(v, 1),
    bruch: (d) => d.wert / d.gewinn,
    beitrag: (q) => q.s * q.w.gw,
    ueber: 'Erwarteter Gewinn je Aktie im Depot',
    depot: (d) => [
      ['Wert der Aktien', eur(d.wert, 0)],
      ['geteilt durch erwarteten Gewinn', eur(d.gewinn, 0)],
    ],
    aktie: (p, nj, art) => [
      ['Kurs je Aktie', eur(p.w.kurs)],
      [`geteilt durch ${art} je Aktie, erwartet`, eur(p.w.gw)],
      ['Wert deiner Aktien', eur(p.v)],
      [`${art}, der auf dich entfällt`, eur(p.s * p.w.gw), 1],
    ],
  },
  renk: {
    name: (nj) => `Dividendenrendite ${nj}`,
    hat: () => true,
    zahl: (v) => PZ(v),
    bruch: (d) => d.div / d.wert,
    beitrag: (q) => q.s * q.dn,
    ueber: 'Dividenden',
    depot: (d, nj) => [
      [`Dividenden ${nj}, brutto`, eur(d.div, 0)],
      ['geteilt durch Depotwert', eur(d.wert, 0)],
    ],
    aktie: (p, nj) => [
      [`Dividende je Aktie ${nj}`, eur(p.dn, 3)],
      ['geteilt durch Kurs je Aktie', eur(p.w.kurs)],
      ['Deine Dividende, brutto', eur(p.s * p.dn), 1],
    ],
  },
  aus: {
    name: () => 'Ausschüttungsquote',
    hat: (q) => q.w.gw,
    zahl: (v) => PZ(v, 0),
    bruch: (d) => d.div / d.gewinn,
    beitrag: (q) => q.s * q.dn,
    ueber: 'Dividenden',
    depot: (d, nj) => [
      [`Dividenden ${nj}, brutto`, eur(d.div, 0)],
      ['geteilt durch erwarteten Gewinn', eur(d.gewinn, 0)],
    ],
    aktie: (p, nj, art) => [
      [`Dividende je Aktie ${nj}`, eur(p.dn, 3)],
      [`geteilt durch ${art} je Aktie, erwartet`, eur(p.w.gw)],
      ['Deine Dividende, brutto', eur(p.s * p.dn), 1],
      [`${art}, der auf dich entfällt`, eur(p.s * p.w.gw)],
    ],
  },
  ver: {
    name: () => 'Kursänderung in einem Jahr',
    hat: (q) => q.w.alt,
    zahl: (v) => VZ(v),
    bruch: (d) => d.wert / d.alt - 1,
    beitrag: (q) => q.s * (q.w.kurs - q.w.alt),
    ueber: 'Beitrag der Aktien',
    depot: (d) => [
      ['Wert vor einem Jahr', eur(d.alt, 0)],
      ['Wert heute', eur(d.wert, 0)],
      ['Unterschied', VE(d.wert - d.alt), 1],
    ],
    aktie: (p) => [
      ['Kurs vor einem Jahr', eur(p.w.alt)],
      ['Kurs heute', eur(p.w.kurs)],
      ['Unterschied je Aktie', VE(p.w.kurs - p.w.alt, 2)],
      [`Für deine ${stk(p)}`, VE(p.s * (p.w.kurs - p.w.alt)), 1],
    ],
  },
};
function kennzahlFenster(art, x, { nj, P, p }) {
  const k = KENNZAHL[art],
    summen = (l) => ({
      wert: sum(l, 'v'),
      gewinn: l.reduce((a, q) => a + q.s * (q.w.gw || 0), 0),
      alt: l.reduce((a, q) => a + q.s * (q.w.alt || 0), 0),
      div: l.reduce((a, q) => a + q.s * q.dn, 0),
    });
  if (p)
    return {
      titel: esc(p.w.n),
      wert: k.zahl(k.bruch(summen([p]))),
      unter: k.name(nj),
      inhalt: zeilen(k.aktie(p, nj, esc(p.w.art || 'Gewinn'))),
      aktie: x,
    };
  const depot = P.filter((q) => q.s > 0),
    mit = depot.filter(k.hat),
    d = summen(mit);
  return {
    titel: k.name(nj),
    wert: mit.length ? k.zahl(k.bruch(d)) : '–',
    unter:
      mit.length < depot.length
        ? `Dein Depot, gerechnet mit ${mit.length} von ${depot.length} Aktien`
        : 'Dein ganzes Depot',
    inhalt:
      zeilen(k.depot(d, nj)) +
      zwischen(k.ueber) +
      balken(
        mit.map((q) => ({ n: q.w.n, v: k.beitrag(q), id: q.id, ziel: zuFenster(art, q.id) })).sort((a, b) => b.v - a.v),
        (v) => (art === 'ver' ? VE(v) : eur(v, 0)),
      ),
  };
}
