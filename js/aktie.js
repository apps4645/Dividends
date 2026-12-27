'use strict';
// Seite einer Aktie, ein Abschnitt je Funktion.

V.wert = (A) => {
  const id = S.wert,
    w = holeWert(id);
  if (!w) {
    S.tab = 'depot';
    return V.depot(A);
  }
  if (!imBuch(id)) return merkSeite(id);
  const p = pos(id),
    T = termine(id),
    Z = A.filter((z) => z.id === id),
    Y = jahreVon(id);
  return `${aktienKopf(id, 'depot', 'Depot', p.s > 0 ? zahltText(T) : 'verkauft')}
${p.s > 0 ? bestandTeil(id, p, sum(imJahr(Z, S.jahr))) : verkauftKopf(id)}
${tilgungTeil(id, p.s > 0)}
${renditeTeil(id, p.s > 0)}
${newsWert(id)}
${dividendeTeil(id, T, Y)}
${w.gtext ? `<section>${ueb(w)}</section>` : ''}
${kaeufeTeil(id)}
${zahlungenTeil(T, Z, Y)}`;
};
// Farbiger Kopf mit Zurück-Knopf (Ziel und Name) und den Knöpfen für Analyse und Firmenprofil
function aktienKopf(id, tab, name, text) {
  const w = holeWert(id);
  return `<section class="ganz kopf" style="${fb(id).slice(1)}"><div class="fl"><button class="b" data-a="tab" data-v="${tab}">‹ ${name}</button><span class="knoepfe">${w.bericht ? `<button class="b info" data-a="bericht" aria-label="Analyse zu ${esc(w.n)}">A</button>` : ''}${w.profil ? `<button class="b info" data-a="det" data-v="firma|${esc(id)}" aria-label="Über ${esc(w.n)}">i</button>` : ''}</span></div><h1 style="margin-top:14px">${esc(w.n)}</h1>${w.isin ? `<p class="mu">${esc(w.isin)}${w.wkn ? `, WKN ${esc(w.wkn)}` : ''}, ${text}</p>` : ''}</section>`;
}
const zahltText = (T) => {
  const oft = imJahr(T, heute.slice(0, 4)).length;
  return oft
    ? `zahlt ${{ 1: 'einmal', 2: 'zweimal', 4: 'viermal' }[oft] || oft + '-mal'} im Jahr`
    : 'zahlt keine Dividende';
};
// Säulen mit der Dividende je Aktie, T alle Termine der Aktie
function dividendeTeil(id, T, Y) {
  const w = holeWert(id),
    js = Y.map((y) => imJahr(T, y)),
    h = (l) => sum(l, 'dps'),
    mx = Math.max(0.01, ...js.map(h));
  return `<section><h2>Dividende je Aktie in €, brutto</h2>${jahrSaeulen(
    js.map(
      (l, i) =>
        `<button data-a="det" data-v="wy|${Y[i]}">${de(h(l))}${['est', 'ann', 'paid']
          .map((s) => {
            const q = h(l.filter((t) => status(t) === s));
            return q ? `<i class="${s === 'est' ? 'ges' : ''}" style="height:${(q / mx) * 170}px${fb(id)}"></i>` : '';
          })
          .join('')}</button>`,
    ),
    Y,
    js.flat().some((t) => status(t) === 'est'),
  )}${w.info ? `<p class="mu" style="margin-top:12px">${esc(w.info)}</p>` : ''}</section>`;
}
// Wie viel vom Geld für alle Käufe schon als Dividende zurückgekommen ist
function tilgungTeil(id, imDepot) {
  if (herkunft(id)) return '';
  const e = ertrag(id, 'k'),
    teil = e ? e.div / e.ein : 0,
    offen = e ? e.ein - e.div : 0;
  return `<section>${kopfBn('Durch Dividenden getilgt')}${
    e
      ? `<div class="gross">${PZ(teil)}</div><div class="tilgung"><i style="width:${Math.min(100, teil * 100)}%${fb(id)}"></i></div><p>${eur(e.div, 0)} von ${eur(e.ein, 0)} Kaufwert sind ${bnWort()} schon als Dividende zurück. ${offen <= 0 ? 'Der Kauf ist damit ganz bezahlt.' : imDepot ? `Es fehlen noch ${eur(offen, 0)}.` : 'Weitere Dividenden kommen nach dem Verkauf nicht dazu.'}</p>${imDepot && K.some((k) => k.w === id && k.art === 'v') ? '<p class="mu">Gezählt sind alle Käufe, auch die inzwischen verkauften Aktien.</p>' : ''}`
      : '<p class="mu">Dafür fehlt der Kaufkurs.</p>'
  }</section>`;
}
// Seite einer abgespaltenen Aktie: ihr eigenes Ergebnis und wo es mitzählt
function abspaltTeil(id, von) {
  const b = bilanz([id], grundlage());
  return `<section>${kopfBn('Total Return')}<div class="gross">${VE(b.ges, 0)}</div><p class="les" style="margin:8px 0">Diese Aktien kamen durch eine Abspaltung ohne Kaufpreis zu dir. Alles daraus ist Gewinn und zählt bei ${esc(holeWert(von).n)} mit.</p>${bloecke([b.erloes > 0 && ['Verkaufswert', eur(b.erloes)], b.v > 0 && ['Wert heute', eur(b.v)]], [[`Gezahlte Dividenden ${bnWort()}`, VE(b.div, 2), 'farbig'], stReihe(b.st, 2), ['Zusammen', VE(b.ges, 2), 'summe']])}<button class="b" data-a="wert" data-v="${esc(von)}" style="margin-top:12px">${esc(holeWert(von).n)} öffnen</button></section>`;
}
const gewinnWort = (v, imDepot) => (imDepot ? 'Kurs' : 'Verkaufs') + (v < 0 ? 'verlust' : 'gewinn');
function renditeTeil(id, imDepot) {
  const von = herkunft(id);
  if (von) return abspaltTeil(id, von);
  const G = grundlage(),
    k = ertrag(id, 'k', G),
    j = ertrag(id, 'j', G),
    pa = k ? proJahr([id], G) : null;
  const kt = k && kursTeile(k);
  const teile = !k
    ? '<p class="mu" style="margin-top:12px">Für den Wert seit Kauf fehlt der Kaufkurs.</p>'
    : bloecke(
        [
          ['Kaufwert', eur(k.ein)],
          kt.erloes > 0 && ['Verkaufswert', eur(kt.erloes)],
          imDepot && ['Wert heute', eur(kt.v)],
        ],
        [
          [gewinnWort(kt.selbst, imDepot), VE(kt.selbst, 2), 'farbig'],
          ...kt.ab.map((a) => [`Abspaltung ${esc(a.n)}`, VE(a.kurs, 2), 'farbig']),
          [`Gezahlte Dividenden ${bnWort()}`, VE(k.div, 2), 'farbig'],
          stReihe(k.st, 2),
          ['Zusammen', VE(k.ges, 2), 'summe'],
        ],
        [['Gesamtrendite', VZ(k.pz)], paReihe(pa, [id])],
      ) + trHinweis('k', [], id);
  return `<section>${kopfBn('Total Return')}<div class="kz"><button data-a="det" data-v="trk|${esc(id)}">Seit Kauf<b>${k ? VZ(k.pz) : 'offen'}</b></button>${imDepot ? `<button data-a="det" data-v="trj|${esc(id)}">Ein Jahr<b>${j ? VZ(j.pz) : 'offen'}</b></button>` : ''}</div>${teile}${probeTeil(id, G)}</section>`;
}
const SICHER = 'Schon sicher sind Dividenden, deren Ex-Tag vorbei ist und die erst noch gezahlt werden.';
// Nur netto, unter dem Total Return: was bliebe, wenn heute alles verkauft würde, mit der Steuer auf den Kursgewinn
function probeTeil(id, G) {
  const p = S.netto ? probeVerkauf(id, G) : null;
  if (!p) return '';
  const e = p.e,
    kt = kursTeile(e),
    mit = p.da.filter((i) => i !== id).map((i) => esc(holeWert(i).n)),
    tag = holeWert(id).tag,
    // Gewinntreiber: Betrag und sein Anteil an der Gesamtrendite, zusammen ergeben sie „Zusammen“ und „Gesamtrendite“
    treiber = (n, b) => [
      `${n}<br><span class="mu">${VZ(b / e.ein)}</span>`,
      Math.abs(b) < 0.005 ? eur(0) : VE(b, 2),
      'farbig',
    ];
  return `<h2 style="margin:28px 0 0">Wenn du heute alles verkaufst</h2><p class="mu" style="margin-top:4px">Nur durchgerechnet${tag ? `, zum Kurs vom ${dat(tag, 1)}` : ''}. An deinem Depot ändert sich nichts.</p>${bloecke(
    [
      ['Kaufwert', eur(e.ein)],
      kt.erloes > 0 && ['Schon früher verkauft', eur(kt.erloes)],
      ['Verkaufswert heute', eur(p.erloes)],
      ['Auszahlung nach Steuern', eur(p.erloes - p.steuer)],
    ],
    [
      treiber(gewinnWort(kt.selbst, true), kt.selbst),
      ...kt.ab.map((a) => treiber(`Abspaltung ${esc(a.n)}`, a.kurs)),
      treiber(`Gezahlte Dividenden ${bnWort()}`, e.div),
      p.offen > 0 && treiber(`Schon sichere Dividenden ${bnWort()}`, p.offen),
      Math.abs(e.st) >= 0.005 &&
        treiber(e.st < 0 ? 'Steuererstattung aus früheren Verkäufen' : 'Steuern auf frühere Verkäufe', -e.st),
      treiber(p.steuer <= -0.005 ? 'Steuererstattung durch diesen Verkauf' : 'Steuern auf diesen Verkauf', -p.steuer),
      ['Zusammen', VE(p.ges, 2), 'summe'],
    ],
    [['Gesamtrendite', VZ(p.pz)], paReihe(p.pa, [id])],
  )}<p class="mu" style="margin-top:12px">${mit.length ? `Mitverkauft: ${mit.join(', ')}. ` : ''}${p.offen > 0 ? SICHER + ' ' : ''}${
    p.gewinn < 0 && p.steuer > -0.005
      ? 'Bei einem Verlust fällt keine Steuer an. Er zählt gegen spätere Gewinne, das ist hier nicht eingerechnet.'
      : 'Berücksichtigt sind der restliche Pauschbetrag und die Verluste aus anderen Verkäufen.'
  }</p>`;
}
function kaeufeTeil(id) {
  const zeile = (k) =>
    `<button class="zeile" data-a="edit" data-v="${esc(k.id)}"><span>${dat(k.d, 1)}${k.an ? ' (angenommen)' : ''}<br><span class="mu">${k.art === 'v' ? 'Verkauf, ' : ''}${stk(k)}${k.k > 0 ? ' zu ' + eur(k.k, k.k < 10 ? 3 : 2) : herkunft(k.w) ? ', durch Abspaltung' : ', Kaufkurs fehlt'}</span></span><b>${E.eins ? '' : 'Ändern'}</b></button>`;
  const l = K.filter((k) => k.w === id)
      .sort((a, b) => b.d.localeCompare(a.d))
      .map(zeile),
    alles = l.join('');
  return `<section><h2>Käufe und Verkäufe</h2>${l.length > 4 ? `<details>${klapp(`${l.length} Einträge ansehen`)}${alles}</details>` : alles}</section>`;
}
const klapp = (t) =>
  `<summary style="min-height:44px;padding:10px 0;font-weight:700;border-top:1px solid var(--ln)">${t}</summary>`;
// T alle Termine der Aktie, Z die eigenen Zahlungen daraus. Ohne Z (Aktie nie gekauft) stehen die Beträge je Aktie da, T kommt dann aus merkZahlungen().
function zahlungenTeil(T, Z, Y) {
  const zeile = (t) => {
    const z = Z?.find((q) => q.pay === t.pay && q.ex === t.ex && q.dps === t.dps),
      krumm = t.u !== 'Pence' && +(t.p * 100).toFixed(4) % 1,
      betrag = t.p ? `${de(t.p, krumm ? 4 : 2)} ${t.u}, ` : '';
    return `<div class="zeile"><span>${dat(t.pay)}, ${WORT[status(t)]}<br><span class="mu">${betrag}Ex-Tag ${dat(t.ex)}</span></span><b>${z ? eur(z.v) : Z ? 'nicht im Depot' : eur(t.v, 3)}</b></div>`;
  };
  const jahr = (y) =>
    `<details ${y === S.jahr ? 'open' : ''}>${klapp(`${y}: ${Z ? eur(sum(imJahr(Z, y))) : eur(sum(imJahr(T, y)), 3)}`)}${imJahr(
      T,
      y,
    )
      .map(zeile)
      .join('')}</details>`;
  return `<section><h2>Alle Zahlungen${Z ? '' : ' je Aktie'}, ${bnWort()}</h2>${[...Y].reverse().map(jahr).join('')}</section>`;
}
// Kacheln oben auf der Seite einer Aktie: [Name, Wert, Zusatz]
const kennKacheln = (l) =>
  `<section><div class="kachel">${l.map(([n, v, z]) => `<div>${n}<b>${v}</b>${z ? `<span class="mu">${z}</span>` : ''}</div>`).join('')}</div></section>`;
// Kurs in der Börsenwährung und sein Tag
const kursZusatz = (w) =>
  [w.u && w.u !== '€' && w.kurs ? `${de(w.kurs / FX[w.u])} ${w.u}` : '', w.tag && `vom ${dat(w.tag)}`]
    .filter(Boolean)
    .join(', ');
// div = eigene Dividenden im gewählten Jahr, brutto oder netto
function bestandTeil(id, p, div) {
  const w = p.w,
    e = posEnde(id, S.jahr),
    name = (auf) => `Dividendenrendite ${S.jahr} auf ${auf}, ${bnWort()}`;
  return kennKacheln([
    ['Bestand', stk(p)],
    ['Ø Kaufkurs', p.ohne ? 'fehlt' : eur(p.c / p.s)],
    ['Aktueller Kurs', w.kurs ? eur(w.kurs) : 'fehlt', kursZusatz(w)],
    ['Kaufwert', p.ohne ? 'fehlt' : eur(p.c)],
    [
      'Wert heute',
      w.kurs ? eur(p.v) : 'offen',
      w.kurs && p.c > 0 && !p.ohne && `${VZ(p.v / p.c - 1)} gegenüber Kaufwert`,
    ],
    // gemessen am Jahresschnitt: was im Jahr gekauft oder verkauft wurde, zählt nur für seine Tage im Depot
    [name('Kaufkurs'), e.ohne || !(e.cz > 0) ? 'offen' : PZ(div / e.cz), anteilig(e) && schnittWort(e)],
    [
      name(S.jahr < DIESES ? 'Jahresendkurs' : 'Kurs'),
      e.vz > 0 ? PZ(div / e.vz) : 'offen',
      anteilig(e) && schnittWort(e),
    ],
  ]);
}
function verkauftKopf(id) {
  // Käufe oder Verkäufe zusammen: Stück und Wert, null wenn ein Kurs fehlt
  const seite = (verkauf) => {
    const l = K.filter((k) => k.w === id && (k.art === 'v') === verkauf);
    return l.every((k) => k.k > 0) || herkunft(id)
      ? { s: sum(l, 's'), wert: l.reduce((a, k) => a + k.s * k.k, 0) }
      : null;
  };
  const kauf = seite(false),
    verkauf = seite(true),
    kurs = (q) => (q?.s > 0 ? eur(q.wert / q.s) : 'fehlt'),
    wert = (q) => (q ? eur(q.wert) : 'fehlt'),
    stueck = (q) => q && stk(q);
  return (
    kennKacheln([
      ['Ø Kaufkurs', kurs(kauf)],
      ['Ø Verkaufskurs', kurs(verkauf)],
      ['Kaufwert', wert(kauf), stueck(kauf)],
      [
        'Verkaufswert',
        wert(verkauf),
        verkauf && (kauf?.wert > 0 ? `${VZ(verkauf.wert / kauf.wert - 1)} gegenüber Kaufwert` : stueck(verkauf)),
      ],
    ]) +
    '<section><p>Du hast alle Aktien verkauft. Der Total Return rechnet mit deinem Verkaufserlös, der heutige Kurs spielt keine Rolle mehr.</p></section>'
  );
}
