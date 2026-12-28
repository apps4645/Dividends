'use strict';
// Vergleich mit dem Index auf dem Schirm: beide Methoden nebeneinander und dahinter Fenster, die jede Methode an einem Rechenbeispiel erklären.

const METHODEN = {
  geld: ['Geldgewichtet', 'Was hat dein Geld gebracht?'],
  zeit: ['Zeitgewichtet', 'Wie gut war deine Auswahl?'],
  verkauf: ['Heute alles verkauft und versteuert', 'Was bliebe nach allen Steuern?'],
};
const verkaufSteuerWort = (q) => (q.steuer < -0.5 ? 'Steuererstattung beim Verkauf' : 'Steuern beim Verkauf');
const pzOffen = (q) => (q == null ? 'offen' : VZ(q));
// Balken je Eintrag, der beste zuerst. wert liefert die Prozente, klein die Zeile darunter.
// mit setzt den Maßstab, damit Balken vor und nach dem Verkauf vergleichbar sind.
function methodenBalken(R, wert, klein, ziel, mit = wert) {
  const l = R.filter((q) => wert(q) != null).sort((a, b) => wert(b) - wert(a)),
    mx = Math.max(0.001, ...l.map((q) => Math.max(Math.abs(wert(q)), Math.abs(mit(q) ?? 0))));
  if (!l.length) return '<p class="mu">Dafür fehlen noch Kurse, oder die Zeit ist noch zu kurz.</p>';
  return l
    .map((q) => {
      const v = wert(q),
        k = klein(q),
        farbe = v < 0 ? ';background:var(--ann)' : q.ich ? '' : ';background:var(--grau)';
      return `<button class="bz" data-a="det" data-v="${ziel}"><span>${q.ich ? `<strong>${q.n}</strong>` : esc(q.n)}${k && `<small>${k}</small>`}</span><b>${VZ(v)}</b><i style="width:${(Math.abs(v) / mx) * 100}%${farbe}"></i></button>`;
    })
    .join('');
}
// Überschrift einer Methode, antippen erklärt sie
const methodenKopf = (m, art = '') =>
  `<button class="mth${art}" data-a="det" data-v="mth|${m}"><span><b>${METHODEN[m][0]}</b><small>${METHODEN[m][1]}</small></span><em>Erklären ›</em></button>`;
function vergleichTeil(G) {
  const j = S.vgl === 'j',
    R = indexVergleich(j ? 'j' : 'g', G);
  if (!R.length) return '';
  const V = R.filter((q) => q.verkauft),
    // eine Methode: oben die Rendite heute, darunter dieselbe nach Verkauf und Steuern
    teil = (m, klein, danach, kleinDanach) =>
      methodenKopf(m) +
      methodenBalken(R, (q) => q[m], klein, 'vgl|') +
      (V.length
        ? methodenKopf('verkauf', ' unter') + methodenBalken(V, danach, kleinDanach, 'mth|verkauf', (q) => q[m])
        : '');
  return `<section>${kopfBn('Vergleich mit dem Index')}${wahl(
    'vgl',
    'Zeitraum',
    j ? 'j' : 'g',
    [
      ['g', 'Seit Beginn'],
      ['j', 'Letztes Jahr'],
    ],
    'margin:8px 0 4px',
  )}<p class="mu">${j ? 'Rendite im letzten Jahr' : 'Rendite pro Jahr seit dem ersten Kauf'}, Dividenden ${bnWort()}.${V.length ? '' : ' Was nach einem Verkauf heute übrig bliebe, siehst du bei „Seit Beginn“ und „Netto“.'}</p>${teil(
    'geld',
    (q) => `Gewinn ${VE(q.ges)}`,
    (q) => q.verkauft.geld ?? q.verkauft.pz,
    (q) => `Gewinn ${VE(q.verkauft.ges)}<br>${verkaufSteuerWort(q.verkauft)} ${eur(Math.abs(q.verkauft.steuer), 0)}`,
  )}${teil(
    'zeit',
    () => '',
    (q) => q.verkauft.zeit,
    () => '',
  )}</section>`;
}

// ---- Rechenbeispiel, erfunden und immer gleich ----
// Zwei Jahre: 200 Aktien zu 50 €, Kurse 55 € und 60 €, Dividenden 2,75 € und 3 €, nach Jahr 1 kommen 5.500 € dazu. Der ETF steigt von 100 € auf 110 € und 121 €.
function beispiel(netto) {
  const satz = netto ? (1.055 + E.ki) / (4 + E.ki) : 0,
    // Jahresrendite aus 10.000 € für zwei Jahre und 5.500 € für eines
    zins = (ende) => (Math.sqrt(5500 ** 2 + 4 * 10000 * ende) - 5500) / 20000 - 1,
    d1 = 200 * 2.75,
    st1 = d1 * satz,
    neu = (d1 - st1) / 55,
    s = 300 + neu,
    d2 = s * 3,
    st2 = d2 * satz,
    wert = s * 60,
    ende = wert + d2 - st2,
    j1 = (55 + 2.75 * (1 - satz)) / 50,
    j2 = (60 + 3 * (1 - satz)) / 55,
    verkauf = (kursgewinn, frei) => kursgewinn * (1 - frei) * ((1.055 + E.ki) / (4 + E.ki));
  const kurs = wert - 15500 - (d1 - st1),
    st = verkauf(kurs, 0),
    etf = 150 * 121,
    stEtf = verkauf(etf - 15500, TEILFREI);
  return {
    satz,
    d1,
    st1,
    neu,
    s,
    d2,
    st2,
    wert,
    ende,
    kurs,
    ges: ende - 15500,
    j1,
    j2,
    geld: zins(ende),
    zeit: Math.sqrt(j1 * j2) - 1,
    st,
    rest: ende - st,
    geldV: zins(ende - st),
    zeitV: Math.sqrt((j1 * j2 * (ende - st)) / ende) - 1,
    etf: {
      ende: etf,
      ges: etf - 15500,
      geld: 0.1,
      zeit: 0.1,
      st: stEtf,
      rest: etf - stEtf,
      geldV: zins(etf - stEtf),
      zeitV: Math.sqrt((1.21 * (etf - stEtf)) / etf) - 1,
    },
  };
}
// Ein Schritt im Beispiel: Nummer, Titel, Satz und Rechenzeilen wie bei bloecke()
const schritt = (nr, titel, satz, zeilen = []) =>
  `<div class="schritt"><i>${nr}</i><div><b>${titel}</b><p>${satz}</p>${zeilen.length ? bloecke(zeilen) : ''}</div></div>`;
const abzug = (v) => `− ${eur(v, 0)}`;
const steuerZeile = (b, st) => b.satz > 0 && [`Abgeltungsteuer mit Soli, ${PZ(b.satz)}`, abzug(st)];
// Zahl und Zeichen bleiben beim Umbruch zusammen
const fest = (h) => h.replace(/(\d) (€|%)/g, '$1\u00a0$2').replace(/([×÷−]) (\d)/g, '$1\u00a0$2');
const merksatz = (text) => `<p class="merke"><b>Merke</b>${text}</p>`;
// dreispaltige Tafel: Kopf und Zeilen [Name, a, b]
const tafel = (l) =>
  `<div class="vn tafel">${l.map(([n, a, b], i) => (i ? `<span>${n}</span><span>${a}</span><span>${b}</span>` : `<span class="mu">${n}</span><span class="mu">${a}</span><span class="mu">${b}</span>`)).join('')}</div>`;

// Was der Regler „Zins“ ergibt: Wächst das eigene Geld damit genau auf den Endwert?
function methodeZins(z) {
  const b = beispiel(S.netto),
    [lang, kurz] = [10000 * (1 + z) ** 2, 5500 * (1 + z)],
    summe = lang + kurz,
    passt = Math.round(z * 1000) === Math.round(b.geld * 1000);
  return (
    bloecke([
      ['10.000 € wachsen 2 Jahre auf', eur(lang, 0)],
      ['5.500 € wachsen 1 Jahr auf', eur(kurz, 0)],
      ['Zusammen', eur(summe, 0), 'summe'],
      ['Gebraucht werden', eur(b.ende, 0)],
    ]) +
    `<p class="${passt ? 'plus' : 'mu'}" style="font-weight:700;margin-top:8px">${passt ? `Passt: ${PZ(z)} ist die geldgewichtete Rendite.` : summe < b.ende ? 'Zu wenig, der Zins muss höher sein.' : 'Zu viel, der Zins muss niedriger sein.'}</p>`
  );
}
function methodeSchieben(r) {
  $('#mza').innerHTML = fest(methodeZins(r.value / 1000));
  $('#mzw').textContent = PZ(r.value / 1000);
}

// Die Schritte im Depot und im ETF
function geldBeispiel() {
  const b = beispiel(S.netto),
    stk2 = de(b.neu, 2).replace(',00', ''),
    alle = de(b.s, 2).replace(',00', '');
  return (
    `<div class="schritte">${zwischen('Dein Depot')}` +
    schritt(1, 'Du kaufst, Anfang Jahr 1', 'Das ist Geld von deinem Konto, also dein Einsatz.', [
      ['200 Aktien × 50 €', eur(10000, 0)],
      ['Eigenes Geld bisher', eur(10000, 0), 'summe'],
    ]) +
    schritt(
      2,
      'Die Dividende kommt, Ende Jahr 1',
      'Der Kurs steht bei 55 €. Die Dividende ist Ertrag und zählt genau jetzt, einmal.',
      [
        ['Aktien: 200 × 55 €', eur(11000, 0)],
        ['Dividende: 200 × 2,75 €', '+' + eur(b.d1, 0)],
        steuerZeile(b, b.st1),
        b.satz > 0 && ['Kommt an', eur(b.d1 - b.st1, 0), 'summe'],
      ],
    ) +
    schritt(
      3,
      'Du legst sie wieder an',
      `Das ist kein neues Geld und kein neuer Ertrag. Du tauschst nur Geld gegen Aktien.`,
      [
        [`${eur(b.d1 - b.st1, 0)} ÷ 55 €`, `${stk2} Aktien`],
        ['Eigenes Geld bisher', eur(10000, 0), 'summe'],
      ],
    ) +
    schritt(4, 'Du legst eigenes Geld drauf', 'Das kommt wieder von deinem Konto und erhöht deinen Einsatz.', [
      ['100 Aktien × 55 €', eur(5500, 0)],
      ['Aktien jetzt', `${alle} Stück`],
      ['Eigenes Geld bisher', eur(15500, 0), 'summe'],
    ]) +
    schritt(5, 'Ende Jahr 2', 'Der Kurs steht bei 60 €, und es gibt 3 € Dividende je Aktie.', [
      [`Aktien: ${alle} × 60 €`, eur(b.wert, 0)],
      [`Dividende: ${alle} × 3 €`, '+' + eur(b.d2, 0)],
      steuerZeile(b, b.st2),
      ['Zusammen', eur(b.ende, 0), 'summe'],
    ]) +
    schritt(6, 'Dein Gewinn', 'Alles, was da ist, minus dein eigenes Geld.', [
      ['Kursgewinn', '+' + eur(b.kurs, 0)],
      [`Dividenden ${bnWort()}`, '+' + eur(b.d1 - b.st1 + b.d2 - b.st2, 0)],
      ['Gewinn', '+' + eur(b.ges, 0), 'summe'],
    ]) +
    `${zwischen('Dasselbe im ETF')}` +
    schritt(1, 'Anfang Jahr 1', 'Dieselben 10.000 € eigenes Geld gehen in den ETF.', [
      ['10.000 € ÷ 100 €', '100 Anteile'],
    ]) +
    schritt(
      2,
      'Ende Jahr 1',
      'Deine Dividende fließt hier nicht ein, sie ist kein neues Geld. Nur deine 5.500 € kommen dazu. Seine eigenen Dividenden legt der ETF selbst an, sie stecken schon im Kurs.',
      [
        ['5.500 € ÷ 110 €', '50 Anteile'],
        ['Anteile jetzt', '150', 'summe'],
      ],
    ) +
    schritt(3, 'Ende Jahr 2', 'Der ETF steht bei 121 €.', [
      ['150 × 121 €', eur(b.etf.ende, 0)],
      ['Eigenes Geld', abzug(15500)],
      ['Gewinn', '+' + eur(b.etf.ges, 0), 'summe'],
    ]) +
    '</div>'
  );
}
// Zwei Anleger mit derselben Aktie und verschiedenem Zeitpunkt: hier gehen die Methoden auseinander
const GEGENBEISPIEL = () =>
  `<div>${zwischen('Wann unterscheiden sich beide?')}<p>Eine Aktie fällt im ersten Jahr um 20 % und steigt im zweiten um 50 %. Anna legt gleich 10.000 € an. Ben legt erst 1.000 € an und 9.000 € nach dem Fall.</p>${tafel(
    [
      ['', 'Anna', 'Ben'],
      ['Nach 2 Jahren', eur(12000, 0), eur(14700, 0)],
      ['Zeitgewichtet', VZ(Math.sqrt(1.2) - 1), VZ(Math.sqrt(1.2) - 1)],
      ['Geldgewichtet', VZ(Math.sqrt(1.2) - 1), VZ((Math.sqrt(9000 ** 2 + 4 * 1000 * 14700) - 9000) / 2000 - 1)],
    ],
  )}<p class="mu">Beide hatten dieselbe Aktie, darum ist die zeitgewichtete Rendite gleich. Bens Geld lief besser, weil das meiste erst nach dem Fall dazukam.</p></div>`;

// Womit das Depot an den einzelnen Tagen bewertet ist
function kursWort() {
  const o = ohneTageskurse(),
    alle = o.length === new Set(K.map((k) => k.w)).size;
  if (alle)
    return 'Dein Depot ist eine Näherung: Bekannt sind die Kurse an deinen Kauftagen, zum Jahresende und heute, dazwischen wird geschätzt.';
  return `Dein Depot ist an jedem Kauftag, Verkaufstag, Ex-Tag und Jahresende mit den Schlusskursen dieses Tages bewertet. Für Käufe und Verkäufe gelten deine echten Preise.${o.length ? ` Für ${o.map(esc).join(', ')} fehlen Tageskurse, dort wird zwischen bekannten Kursen geschätzt.` : ''}`;
}
const ERKLAERT = {
  geld(R) {
    const b = beispiel(S.netto),
      [ich, ...X] = R,
      heuteTag = TAG(heute),
      // eigenes Geld je Jahr und was mit dem Zins bis heute daraus würde
      jahre = {};
    if (ich?.geld != null)
      for (const [t, v] of ich.N) {
        const q = (jahre[TAGNAME(t).slice(0, 4)] ??= [0, 0]);
        q[0] -= v;
        q[1] -= v * Math.pow(1 + ich.geld, (heuteTag - t) / 365);
      }
    return (
      `<p>Stell dir ein Sparkonto vor, auf das du an denselben Tagen dieselben Beträge einzahlst. Welchen Zins müsste es zahlen, damit am Ende genau so viel drauf ist wie in deinem Depot? Dieser Zins ist die geldgewichtete Rendite.</p><p>Wann du wie viel eingezahlt hast, zählt also mit.</p>` +
      kopfBn('Rechenbeispiel') +
      `<p class="mu">Erfundene, runde Zahlen über zwei Jahre.${S.netto ? ' Netto ohne Pauschbetrag, damit du die Steuer siehst.' : ''}</p>` +
      geldBeispiel() +
      `<div>${zwischen('Jetzt der Zins')}<p>Die 10.000 € lagen zwei Jahre im Depot, die 5.500 € nur eines. Verschiebe den Regler, bis aus beiden zusammen ${eur(b.ende, 0)} werden.</p><div class="regler"><label><span>Zins</span><input type="range" id="mz" min="0" max="250" step="1" value="50" aria-label="Zins in Zehntelprozent"><b id="mzw">${PZ(0.05)}</b></label></div><div id="mza">${methodeZins(0.05)}</div><p class="mu">Beim ETF geht es genauso auf: 10.000 € und 5.500 € werden mit 10 % pro Jahr zu ${eur(b.etf.ende, 0)}.</p></div>` +
      tafel([
        ['Im Beispiel', 'Depot', 'ETF'],
        ['Eigenes Geld', eur(15500, 0), eur(15500, 0)],
        ['Am Ende', eur(b.ende, 0), eur(b.etf.ende, 0)],
        ['Pro Jahr', `<b>${VZ(b.geld)}</b>`, `<b>${VZ(b.etf.geld)}</b>`],
      ]) +
      merksatz(
        'Eigenes Geld ist Einsatz, Dividende ist Ertrag. Eine wieder angelegte Dividende ist keins von beiden, sie arbeitet einfach im Depot weiter.',
      ) +
      (ich?.geld != null
        ? `<div>${zwischen('So sieht das bei dir aus')}<p>Dein eigenes Geld je Jahr, und was daraus mit ${VZ(ich.geld)} pro Jahr bis heute wird:</p>${tafel(
            [
              ['', 'Eigenes Geld', 'Bis heute'],
              ...Object.entries(jahre).map(([j, [e, w]]) => [j, eur(e, 0), eur(w, 0)]),
              ['<b>Zusammen</b>', `<b>${eur(ich.eigen, 0)}</b>`, `<b>${eur(ich.v, 0)}</b>`],
            ],
          )}<p class="mu">${eur(ich.v, 0)} ist genau der Wert deines Depots heute${ich.topf >= 1 ? `, mit ${eur(ich.topf, 0)} aus Dividenden und Verkäufen, die noch nicht wieder angelegt sind` : ''}. ${X.map((q) => `Im ${esc(q.n)} wären es ${eur(q.v, 0)}, das sind ${pzOffen(q.geld)} pro Jahr`).join('. ')}.</p></div>`
        : '')
    );
  },
  zeit(R) {
    const b = beispiel(S.netto),
      [ich, ...X] = R,
      satz = b.satz,
      d = (v) => eur(v * (1 - satz)),
      Y = Object.keys(ich?.je || {}),
      kette = (q) => Object.values(q.je).reduce((a, f) => a * f, 1);
    return (
      `<p>Hier zählt nur, was deine Aktien in jedem Jahr geschafft haben. Ob gerade 1.000 € oder 100.000 € im Depot lagen, ist egal. So lässt sich deine Auswahl fair mit einem Index vergleichen.</p>` +
      kopfBn('Rechenbeispiel') +
      `<p class="mu">Dieselbe Aktie wie bei „Geldgewichtet“. Es reicht, eine einzige davon anzuschauen.${S.netto ? ' Netto ohne Pauschbetrag.' : ''}</p><div class="schritte">` +
      schritt(1, 'Jahr 1', 'Was wurde aus 50 €?', [
        ['Kurs am Ende', eur(55)],
        [`Dividende ${bnWort()}`, '+' + d(2.75)],
        ['Zusammen', eur(50 * b.j1), 'summe'],
        [`${eur(50 * b.j1)} ÷ 50 €`, VZ(b.j1 - 1)],
      ]) +
      schritt(
        2,
        'Dein Nachkauf',
        'Der spielt hier keine Rolle. Er macht das Depot größer, aber die Aktie nicht besser. Deshalb wird vor jedem Kauf neu angefangen zu rechnen.',
      ) +
      schritt(3, 'Jahr 2', 'Was wurde aus 55 €?', [
        ['Kurs am Ende', eur(60)],
        [`Dividende ${bnWort()}`, '+' + d(3)],
        ['Zusammen', eur(55 * b.j2), 'summe'],
        [`${eur(55 * b.j2)} ÷ 55 €`, VZ(b.j2 - 1)],
      ]) +
      schritt(
        4,
        'Beide Jahre verketten',
        'Aus 1 € wird erst der eine Faktor, dann der andere. Darum werden die Jahre malgenommen, nicht addiert.',
        [
          [`${de(b.j1, 3)} × ${de(b.j2, 3)}`, de(b.j1 * b.j2, 3)],
          ['Insgesamt', VZ(b.j1 * b.j2 - 1)],
          ['Pro Jahr', VZ(b.zeit), 'summe'],
        ],
      ) +
      schritt(
        5,
        'Dasselbe beim ETF',
        'Von 100 € auf 110 € und dann auf 121 €. Seine Dividenden stecken schon im Kurs.',
        [
          ['1,100 × 1,100', '1,210'],
          ['Pro Jahr', VZ(b.etf.zeit), 'summe'],
        ],
      ) +
      '</div>' +
      GEGENBEISPIEL() +
      merksatz('Zeitgewichtet sagt, wie gut die Auswahl war. Geldgewichtet sagt, was dein Geld gebracht hat.') +
      (Y.length
        ? `<div>${zwischen('So sieht das bei dir aus')}<div class="vn vier">${[['', 'Depot', ...X.slice(0, 2).map((q) => esc(q.n))], ...Y.map((j) => [j, VZ(ich.je[j] - 1), ...X.slice(0, 2).map((q) => (q.je[j] ? VZ(q.je[j] - 1) : '–'))]), ['<b>Aus 1 €</b>', `<b>${eur(kette(ich))}</b>`, ...X.slice(0, 2).map((q) => `<b>${eur(kette(q))}</b>`)], ...(ich.zeit == null ? [] : [['<b>Pro Jahr</b>', `<b>${VZ(ich.zeit)}</b>`, ...X.slice(0, 2).map((q) => `<b>${pzOffen(q.zeit)}</b>`)]])].map((r, i) => r.map((v) => `<span${i ? '' : ' class="mu"'}>${v}</span>`).join('')).join('')}</div><p class="mu">Das erste Jahr beginnt am ${dat(TAGNAME(ich.N[0][0]), 1)}, das letzte läuft noch. ${kursWort()}</p></div>`
        : '')
    );
  },
  verkauf(R) {
    const b = beispiel(true),
      e = b.etf,
      l = R.filter((q) => q.verkauft),
      [ich, ...X] = l,
      teil = (q) => {
        const s = q.verkauft;
        return bloecke(
          [
            ['Wert heute', eur(q.v, 0)],
            [verkaufSteuerWort(s), (s.steuer > 0 ? '− ' : s.steuer < 0 ? '+' : '') + eur(Math.abs(s.steuer), 0)],
            s.offen > 0 && ['Schon sichere Dividenden netto', '+' + eur(s.offen, 0)],
            ['Auszahlung', eur(s.rest, 0), 'summe'],
            ['Eigenes Geld', abzug(q.eigen)],
            ['Gewinn', VE(s.ges), 'summe'],
          ],
          [
            ['Gewinn auf eigenes Geld', VZ(s.pz)],
            ['Geldgewichtet pro Jahr', pzOffen(s.geld)],
            ['Zeitgewichtet pro Jahr', pzOffen(s.zeit)],
            !q.ich && [
              ich.verkauft.ges >= s.ges ? 'Dein Vorsprung' : 'Dein Rückstand',
              eur(Math.abs(ich.verkauft.ges - s.ges), 0),
              'summe',
            ],
          ],
        );
      };
    return (
      `<p>Solange du nicht verkaufst, ist der Kursgewinn noch nicht versteuert. Hier wird durchgerechnet, was übrig bliebe, wenn Depot und ETF heute verkauft würden. Erst dann sind beide wirklich vergleichbar.</p>` +
      zwischen('Rechenbeispiel') +
      `<p class="mu">Das Beispiel von „Geldgewichtet“ geht weiter: Am Ende von Jahr 2 verkaufst du alles. Netto und ohne Pauschbetrag.</p><div class="schritte">` +
      schritt(1, 'Dein Depot', 'Die Dividenden sind schon versteuert, jetzt ist der Kursgewinn dran, und zwar ganz.', [
        ['Wert vor dem Verkauf', eur(b.ende, 0)],
        ['Kursgewinn', eur(b.kurs, 0)],
        [`Davon ${PZ(b.satz)} Steuer`, abzug(b.st)],
        ['Bleibt', eur(b.rest, 0), 'summe'],
      ]) +
      schritt(
        2,
        'Der ETF',
        'Bei Aktien-ETFs sind 30 % des Gewinns steuerfrei, weil der Fonds einen Teil schon selbst versteuert.',
        [
          ['Wert vor dem Verkauf', eur(e.ende, 0)],
          ['Gewinn', eur(e.ges, 0)],
          ['Davon steuerpflichtig, 70 %', eur(e.ges * (1 - TEILFREI), 0)],
          [`Davon ${PZ(b.satz)} Steuer`, abzug(e.st)],
          ['Bleibt', eur(e.rest, 0), 'summe'],
        ],
      ) +
      schritt(3, 'Beide Methoden noch einmal', 'Gerechnet wird wie vorher, nur mit dem Betrag, der übrig bleibt.') +
      '</div>' +
      tafel([
        ['', 'Depot', 'ETF'],
        ['Eigenes Geld', eur(15500, 0), eur(15500, 0)],
        ['Bleibt', eur(b.rest, 0), eur(e.rest, 0)],
        ['Gewinn', '+' + eur(b.rest - 15500, 0), '+' + eur(e.rest - 15500, 0)],
        ['Geldgewichtet', `<b>${VZ(b.geldV)}</b>`, `<b>${VZ(e.geldV)}</b>`],
        ['Zeitgewichtet', `<b>${VZ(b.zeitV)}</b>`, `<b>${VZ(e.zeitV)}</b>`],
      ]) +
      merksatz(
        'Dividenden werden sofort versteuert, Kursgewinne erst beim Verkauf. Der ETF zahlt dabei weniger, weil 30 % frei sind.',
      ) +
      (ich
        ? `<div>${zwischen('So sieht das bei dir aus')}</div>` +
          l.map((q) => `<div>${zwischen(esc(q.n))}${teil(q)}</div>`).join('') +
          `<p class="mu">${ich.verkauft.offen > 0 ? SICHER + ' ' : ''}Der ETF zahlt außerdem jeden Januar Steuer auf die Vorabpauschale, einen kleinen angenommenen Ertrag. Bis heute waren das ${X.map((q) => `${eur(q.bisher, 0)} beim ${esc(q.n)}`).join(' und ')}. Der Pauschbetrag gilt auch dort jedes Jahr, in deinem Depot verbrauchen ihn zuerst die Dividenden.</p>`
        : '<p class="mu">Deine eigenen Zahlen stehen hier, sobald alle Kurse da sind.</p>')
    );
  },
};
Object.assign(FENSTER, {
  // Erklärung einer Methode mit Rechenbeispiel und den eigenen Zahlen
  mth(x) {
    const m = METHODEN[x] ? x : 'geld';
    // der gedachte Verkauf gilt immer netto
    const netto = S.netto;
    if (m === 'verkauf') S.netto = true;
    try {
      const R = indexVergleich('g'),
        ich = R[0],
        w = m === 'verkauf' ? ich?.verkauft?.geld : ich?.[m];
      return {
        titel: METHODEN[m][0],
        wert: w == null ? '' : VZ(w),
        unter:
          w == null
            ? METHODEN[m][1]
            : `${METHODEN[m][1]} Dein Depot pro Jahr, ${m === 'verkauf' ? 'geldgewichtet' : bnWort()}`,
        inhalt: fest(ERKLAERT[m](R)),
      };
    } finally {
      S.netto = netto;
    }
  },
  // Die Zahlen von Depot und Indizes untereinander
  vgl() {
    const j = S.vgl === 'j',
      R = indexVergleich(j ? 'j' : 'g'),
      [ich, ...X] = R;
    if (!ich) return { titel: 'Vergleich mit dem Index', wert: 'offen', unter: 'Dafür fehlen noch Kurse.', inhalt: '' };
    const teil = (q) =>
      bloecke(
        [
          [j ? 'Wert vor einem Jahr und neues Geld' : 'Eigenes Geld', eur(q.eigen, 0)],
          ['Wert heute', eur(q.v, 0)],
          ['Gewinn', VE(q.ges), 'summe'],
        ],
        [
          ['Geldgewichtet', pzOffen(q.geld)],
          ['Zeitgewichtet', pzOffen(q.zeit)],
          !q.ich && [
            ich.ges >= q.ges ? 'Dein Vorsprung' : 'Dein Rückstand',
            eur(Math.abs(ich.ges - q.ges), 0),
            'summe',
          ],
        ],
      );
    return {
      titel: 'Vergleich mit dem Index',
      wert: pzOffen(ich.geld),
      unter: `Dein Depot ${j ? 'im letzten Jahr' : `pro Jahr seit ${dat(TAGNAME(ich.N[0][0]), 1)}`}, geldgewichtet, Dividenden ${bnWort()}`,
      inhalt:
        `<div class="mthw">${['geld', 'zeit'].map((m) => methodenKopf(m)).join('')}</div>` +
        teil(ich) +
        X.map((q) => `<div>${zwischen(esc(q.n))}${teil(q)}</div>`).join('') +
        `<p class="mu">In den Index fließt nur dein eigenes Geld, an denselben Tagen. Dividenden und Verkaufserlöse bezahlen im Depot zuerst die nächsten Käufe, sie sind kein neues Geld.${ich.topf >= 1 ? ` ${eur(ich.topf, 0)} davon sind noch nicht wieder angelegt, sie zählen beim Wert heute mit.` : ''}</p><p class="mu">Die Indizes stehen für die ETFs ${X.map((q) => esc(q.etf || q.n)).join(' und ')} in Euro, mit Fondskosten und wieder angelegten Dividenden, Stand ${dat(X[0].tag, 1)}. ${S.netto ? 'Abgezogen ist bei ihnen jeden Januar die Steuer auf die Vorabpauschale. Die Steuer auf den Kursgewinn fehlt noch, bei den Aktien in deinem Depot auch.' : 'Steuern sind auf beiden Seiten nicht abgezogen.'}</p>` +
        trHinweis('k', ertraege('g').ohne),
    };
  },
});
