'use strict';
// Gemeinsame Bausteine und die Ansichten Analyse und Ausblick. Übersicht, Kalender und Depot stehen in mosaik.js, die Seite einer Aktie in aktie.js.

// ---- Ansichten ----
// Umschalter: Klick-Aktion, Beschriftung für Vorleseprogramme, gewählter Wert, [[Wert, Name], …]
const wahl = (aktion, was, gewaehlt, liste, stil = '') =>
  `<div class="jahre${liste.length > 6 && aktion !== 'dash' ? ' roll' : ''}" role="group" aria-label="${was}"${stil && ` style="${stil}"`}>${liste.map(([v, n]) => `<button type="button" data-a="${aktion}" data-v="${v}" aria-pressed="${v === gewaehlt}">${n}</button>`).join('')}</div>`;
const bn = () =>
  wahl('bn', 'Brutto oder netto', S.netto ? 1 : '', [
    ['', 'Brutto'],
    [1, 'Netto'],
  ]);
// Zeile „Name … Betrag“ und Überschrift mit dem Schalter Brutto/Netto
const zeile = (n, v, fett) =>
    `<div class="zeile">${fett ? `<b>${n}</b><b>${v}</b>` : `<span>${n}</span><span>${v}</span>`}</div>`,
  kopfBn = (text) => `<div class="fl" style="margin-bottom:8px"><h2 style="margin:0">${text}</h2>${bn()}</div>`;
// Blöcke aus Zeilen [Name, Betrag, Art, Klickziel]. Art „farbig“ färbt nach Vorzeichen, „summe“ hebt hervor. Leere Zeilen und Blöcke fallen weg.
const bloecke = (...l) => {
  const reihe = ([n, v, art, ziel]) => {
    const tag = ziel ? 'button' : 'div';
    const farbe = art !== 'farbig' ? '' : v.startsWith('+') ? 'plus' : v.startsWith('−') ? 'minus' : '';
    return `<${tag} class="zeile${art === 'summe' ? ' summe' : ''}"${ziel ? ` ${ziel}` : ''}><span>${n}</span><span${farbe && ` class="${farbe}"`}>${v}</span></${tag}>`;
  };
  return `<div class="bloecke">${l
    .map((b) => b.filter(Boolean).map(reihe).join(''))
    .filter(Boolean)
    .map((b) => `<div>${b}</div>`)
    .join('')}</div>`;
};
// Rendite pro Jahr mit der Haltedauer, auf die sie sich verteilt
const paReihe = (pa, l) => [
  `Rendite pro Jahr<br><span class="mu">${dauerWort(l)}</span>`,
  pa == null ? 'ab einem Jahr' : VZ(pa),
];
const JAHRE = () => Array.from({ length: J1 - J0 + 1 }, (_, i) => J0 + i);
const wischen = (Y, je, ganz) =>
  Y.length > 5 && !passt(Y.length, je, ganz) ? '<p class="mu">Für frühere Jahre nach rechts wischen.</p>' : '';
// Säulen je Jahr mit den Jahreszahlen darunter, frühere Jahre erreicht man durch Wischen. gesch: es gibt gestreifte Säulen
const jahrSaeulen = (saeulen, Y, gesch) =>
  `<div class="roll ende" tabindex="0" aria-label="Säulen je Jahr"><div class="sb">${saeulen.join('')}</div><div class="sbx">${Y.map((y) => `<span>${y}</span>`).join('')}</div></div>${gesch ? legende(wischen(Y, 37)) : wischen(Y, 37)}`;
// „Gesamt“ zählt alles vom ersten Kauf bis heute. Kalender und Aktienseite zeigen immer ein Jahr.
const gesamt = () => S.gesamt && ['start', 'analyse', 'depot'].includes(S.tab);
const imZeitraum = (A) => A.filter((z) => (gesamt() ? z.st === 'paid' : z.pay.startsWith(S.jahr)));
const jahre = () =>
  wahl('jahr', 'Zeitraum', gesamt() ? 'alle' : S.jahr, [['alle', 'Gesamt'], ...JAHRE().map((j) => [j, j])]);
// Dividenden eines Jahres werden am Depotwert am Ende dieses Jahres gemessen, sonst am heutigen
const wertJahr = () => (gesamt() ? DIESES : S.jahr),
  depotwertWort = () => (wertJahr() < DIESES ? `Depotwert Ende ${wertJahr()}` : 'Depotwert heute');
const seitKauf = () => {
  const d = ersterKauf(ids());
  return !d
    ? ''
    : `Vom ersten Kauf im ${M[d.slice(5, 7) - 1]} ${d.slice(0, 4)} bis heute, bei verkauften Aktien bis zum Verkauf.`;
};
// „10 × 1,234 €“ bricht nicht um
const malText = (z) => `${anzahl(z.s_)}\u00a0×\u00a0${de(z.dps, 3)}\u00a0€`;
const zz = (z, l) =>
  `<button class="zeile" data-a="wert" data-v="${esc(z.id)}"><span>${pkt(z.id)}${esc(holeWert(z.id).n)}<br><span class="mu">${dat(z.pay, l)}, ${WORT[z.st]}, ${malText(z)}</span></span><b>${eur(z.v)}</b></button>`;
const leer = `<section class="ganz"><h1>Noch keine Käufe</h1><p style="margin:10px 0 16px">Trag deinen ersten Kauf ein, dann erscheinen hier deine Dividenden.</p><button class="b v" data-a="neu">Kauf eintragen</button></section>`;
const erst = `<section class="ganz"><h1>Einmal einrichten</h1><p style="margin:10px 0 16px">Diese App lädt Depot, Kurse und Dividenden aus deiner privaten Airtable-Base. Dafür braucht sie einmal deinen Airtable-Schlüssel. Er bleibt auf diesem Gerät.</p><button class="b v" data-a="ein">Schlüssel eintragen</button></section>`;
// darunter ist Platz für einen Hinweis
const legende = (hinweis = '') =>
  `<div class="leg"><span><i class="ges" style="background-color:var(--grau)"></i>gestreift: geschätzt</span>${hinweis}</div>`;
const steuerTeil = (L) =>
  `<section><h2>Steuern ${gesamt() ? 'insgesamt' : S.jahr}</h2>${[['Dividenden brutto', 'brutto', 1], ['davon steuerfrei durch Pauschbetrag', 'frei', 1], ...(sum(L, 'teil') ? [['davon steuerfrei bei Fonds (Teilfreistellung)', 'teil', 1]] : []), ...(sum(L, 'quelle') ? [['Quellensteuer im Ausland, 15 %', 'quelle', -1]] : []), [sum(L, 'quelle') ? 'Kapitalertragsteuer, Rest auf 25 %' : 'Kapitalertragsteuer, 25 %', 'kest', -1], ['Solidaritätszuschlag, 5,5 % davon', 'soli', -1], ...(E.ki ? [['Kirchensteuer, ' + de(E.ki * 100, 0) + ' %', 'kirche', -1]] : [])].map(([n, q, f]) => zeile(n, (f < 0 && sum(L, q) ? '− ' : '') + eur(sum(L, q)))).join('')}${zeile('Netto', eur(sum(L, 'netto')), 1)}<button class="b" data-a="ein">Steuern einstellen</button></section>`;
const rechenTeil = () =>
  `<section><h2>Womit gerechnet wird</h2><p class="mu">Gezahlte Dividenden sind mit dem Wechselkurs vom Werktag vor der Zahlung umgerechnet oder, wenn er eingetragen ist, mit dem deiner Bank. Alles andere rechnet mit den heutigen EZB-Kursen: ${KURSINFO}. Ohne den Kurs deiner Bank können ein paar Cent bis Euro fehlen oder zu viel sein.${!gesamt() && K.some((k) => k.an && k.d.slice(0, 4) >= S.jahr) ? ` Für ${S.jahr} fehlen Dividenden, weil der Kauftag einiger Aktien nicht bekannt und später angenommen ist.` : angenommen() ? ' Bei einigen Käufen ist der Kauftag angenommen.' : ''}${angenommen() ? ' Tippe im Depot auf einen Wert, um das zu ändern.' : ''}</p></section>`;
// Erst das Depot nach heutigem Wert, die größte Position oben, danach die verkauften Aktien, die zuletzt verkaufte zuerst
const nachGroesse = () => {
  const wert = (id) => bestand(id) * holeWert(id).kurs,
    ende = (id) => K.reduce((a, k) => (k.w === id && k.art === 'v' && k.d > a ? k.d : a), '');
  return [
    ...aktiv().sort((a, b) => wert(b) - wert(a)),
    ...verkauft().sort((a, b) => ende(b).localeCompare(ende(a)) || holeWert(a).n.localeCompare(holeWert(b).n)),
  ];
};
Object.assign(V, {
  ausblick(A) {
    const Y = JAHRE(),
      G = Y.map((y) => imJahr(A, y)),
      dieses = Math.min(J1, Math.max(J0, DIESES)),
      v = sum(G[dieses - J0]),
      x = sum(G[J1 - J0]);
    return `<section${LAGE.breit ? ' class="ganz"' : ''}><div class="fl"><div><h1>${eur(x, 0)} im Jahr ${J1}</h1><p>${dieses === J1 ? 'Weiter reichen die Schätzungen noch nicht.' : `${dieses} sind es ${eur(v, 0)}.`}</p></div>${bn()}</div></section>
  <section${LAGE.breit ? ' class="ganz"' : ''}>${wachstumBild(A, Y, 1)}</section>
  <section${LAGE.breit ? ' class="ganz jewert"' : ''}><h2>Je Wert</h2><div class="roll ende" tabindex="0" aria-label="Dividenden je Wert und Jahr"><div class="sbx"><b style="display:contents">${Y.map((y) => `<span>${y}</span>`).join('')}</b></div>${nachGroesse()
    .filter((id) => A.some((z) => z.id === id))
    .map(
      (id) =>
        `<div class="zeile jw10"><b>${pkt(id)}${esc(holeWert(id).n)}</b><div class="sbx">${G.map((l) => `<span>${eur(sum(l.filter((z) => z.id === id)), 0)}</span>`).join('')}</div></div>`,
    )
    .join('')}</div></section>
  ${ids()
    .filter((i) => WERTE[i]?.gtext)
    .map((i) => `<section>${ueb(WERTE[i])}</section>`)
    .join('')}`;
  },
  analyse(A) {
    if (S.ana === 'w') return depotAna();
    if (gesamt()) return gesamtAna(A, imZeitraum(A));
    const J = S.jahr,
      L = imJahr(A, J),
      VJ = imJahr(A, J - 1),
      g = sum(L),
      vg = sum(VJ),
      hat = J > J0 && vg > 0;
    const P = ids()
        .map((id) => ({ id, ...posEnde(id, J), div: sum(L.filter((z) => z.id === id)) }))
        .sort((a, b) => b.div - a.div),
      wert = sum(P, 'v') || 1,
      // die Dividende wird am Wert im Jahresschnitt gemessen: unterjährig Gekauftes zählt nur für seine Tage im Depot
      schnitt = sum(P, 'vz') || 1,
      drei = sum(P.slice(0, 3), 'div');
    const kopf = `<section class="ganz anakopf">${anaTab()}<div style="margin-bottom:14px">${jahre()}</div><div class="fl" style="margin-bottom:14px"><h1>Dividenden ${J}</h1>${bn()}</div>`;
    if (!(g > 0)) return `${kopf}<p>In diesem Jahr gibt es keine Dividenden.</p></section>`;
    return `${kopf}
  <div class="kz"><button data-a="det" data-v="mon|">Im Schnitt pro Monat<b>${eur(g / 12, 0)}</b></button><button data-a="det" data-v="ren|">Dividendenrendite auf ${depotwertWort()}<b>${kursLuecke(P) ? 'offen' : PZ(P.reduce((a, p) => a + (p.v > 0 ? p.div : 0), 0) / schnitt)}</b></button><button data-a="det" data-v="vj|">Gegenüber ${J - 1}<b>${hat ? VZ(g / vg - 1) : '–'}</b></button><button data-a="det" data-v="top|">Anteil der größten drei<b>${PZ(drei / (g || 1), 0)}</b></button></div><p class="mu" style="margin-top:8px">Tippe auf Zahlen und Balken, um zu sehen, wie sie sich zusammensetzen.</p></section>
  ${abhaengigTeil(P, g, wert)}
  ${gleichmaessigTeil(L, g)}
  ${verlaufTeil(L, VJ, hat)}
  ${woherTeil(P, L)}
  ${erhoehtTeil(P)}
  ${angenommen() ? '<section class="ganz"><p class="mu">Bei einigen Aktien ist der Kauftag nur angenommen. Vergleiche mit früheren Jahren können deshalb abweichen.</p></section>' : ''}`;
  },
});
// ---- Analyse der Dividenden, ein Abschnitt je Funktion ----
// Säulen je Jahr, darüber Pfeile mit der Veränderung zum Vorjahr. A sind alle Zahlungen, auch erwartete, Y die Jahre, ganz: über alle Spalten.
function wachstumBild(A, Y, ganz) {
  const dieses = DIESES,
    BREIT = passt(Y.length, 60, ganz) ? Math.floor(bildBreite(ganz) / Y.length) : 71,
    SAEULE = LAGE.breit && bildBreite(ganz) > 700 ? 230 : 150,
    HOCH = SAEULE + 106,
    je = Y.map((y) => imJahr(A, y)),
    v = je.map((l) => sum(l)),
    mx = Math.max(1, ...v),
    saeule = je.map((l) => stapel(l, mx, SAEULE)),
    wuchs = v.map((x, i) => (i && v[i - 1] > 0 && x > 0 ? x / v[i - 1] - 1 : null)),
    // Mitte jeder Säule und Oberkante ihrer Beschriftung
    mitte = (i) => i * BREIT + BREIT / 2,
    oben = v.map((x) => HOCH - (x / mx) * SAEULE - 24);
  const pfeil = (w, i) => {
    if (w == null) return '';
    const a = mitte(i - 1) + 9,
      b = mitte(i) - 9,
      hoehe = Math.min(oben[i - 1], oben[i]) - 26,
      farbe = w < 0 ? 'var(--ann)' : 'var(--akz)',
      // höchster Punkt des Bogens
      gipfel = (oben[i - 1] + oben[i] + 6 * hoehe) / 8;
    return `<path d="M${a} ${oben[i - 1]}C${a} ${hoehe} ${b} ${hoehe} ${b} ${oben[i] - 1}" stroke="${farbe}"/><path d="M${b - 5} ${oben[i] - 7}l5 6 5-6" stroke="${farbe}"/><text x="${(a + b) / 2}" y="${gipfel - 7}">${VZ(w, Math.abs(w) < 0.1 ? 1 : 0)}</text>`;
  };
  const knopf = (y, i) =>
      `<button data-a="det" data-v="yr|${y}" aria-label="${y}: ${eur(v[i], 0)}${wuchs[i] == null ? '' : `, ${VZ(wuchs[i])} gegenüber ${y - 1}`}">${eur(v[i], 0)}${saeule[i]}</button>`,
    offen = sum(je[Y.indexOf(dieses)].filter((z) => z.st !== 'paid')),
    kommend = Y.filter((y) => y > dieses),
    prognose = kommend.length > 0;
  return `<p class="les">Die Pfeile zeigen die Veränderung zum Vorjahr, ${bnWort()}.${offen > 0 ? ` In ${dieses} sind ${eur(offen, 0)} enthalten, die noch kommen.` : ''}${prognose ? ` ${kommend.join(' und ')} ${kommend.length > 1 ? 'sind Prognosen' : 'ist eine Prognose'} mit deinen heutigen Stückzahlen.` : ''}</p>
  <div class="roll ende" tabindex="0" aria-label="Dividenden je Jahr"><div class="wt" style="width:${Y.length * BREIT}px${BREIT === 71 ? '' : `;--jahr:${BREIT - 7}px`}"><svg viewBox="0 0 ${Y.length * BREIT} ${HOCH}" width="${Y.length * BREIT}" height="${HOCH}" aria-hidden="true">${wuchs.map(pfeil).join('')}</svg><div class="sb" style="height:${HOCH}px">${Y.map(knopf).join('')}</div><div class="sbx">${Y.map((y) => `<span>${y}${y > dieses ? '<br>Prognose' : ''}</span>`).join('')}</div></div></div>${prognose ? legende(wischen(Y, 60, ganz)) : wischen(Y, 60, ganz)}`;
}
const wachstumTeil = (A) =>
  `<section><h2>Wie viel kam in welchem Jahr?</h2>${wachstumBild(
    A,
    JAHRE().filter((y) => y <= DIESES + 1),
  )}</section>`;
// Alles seit dem ersten Kauf: A sind alle Zahlungen, L nur die schon gezahlten
function gesamtAna(A, L) {
  const g = sum(L),
    G = g || 1,
    Y = JAHRE().filter((y) => y <= DIESES),
    P = ids()
      .map((id) => ({ id, ...pos(id), div: sum(L.filter((z) => z.id === id)) }))
      .filter((p) => p.div > 0)
      .sort((a, b) => b.div - a.div),
    je = Y.map((y) => imJahr(L, y)),
    best = je.reduce((a, l, i) => (sum(l) > sum(je[a]) ? i : a), 0);
  return `<section class="ganz anakopf">${anaTab()}<div style="margin-bottom:14px">${jahre()}</div><div class="fl" style="margin-bottom:8px"><h1>Dividenden gesamt</h1>${bn()}</div><p class="les">${seitKauf()}</p>
  <div class="kz"><button data-a="det" data-v="yrs|">Gezahlt, ${bnWort()}<b>${eur(g, 0)}</b></button><button data-a="det" data-v="mon|">Im Schnitt pro Monat<b>${eur(g / monate(), 0)}</b></button><button data-a="det" data-v="yr|${Y[best]}">Bestes Jahr<b>${Y[best]}</b></button><button data-a="det" data-v="top|">Anteil der größten drei<b>${PZ(sum(P.slice(0, 3), 'div') / G, 0)}</b></button></div></section>
  ${wachstumTeil(A)}
  <section><h2>Wer hat am meisten gezahlt?</h2>${P.map((p) => `<button class="bz" data-a="det" data-v="dw|${esc(p.id)}"><span>${esc(p.w.n)}<small>${PZ(p.div / G)} davon${p.s > 0 ? '' : ', verkauft'}</small></span><b>${eur(p.div, 0)}</b><i style="width:${(p.div / P[0].div) * 100}%${fb(p.id)}"></i></button>`).join('')}</section>
  ${woherTeil(P, L)}
  ${angenommen() ? '<section class="ganz"><p class="mu">Bei einigen Aktien ist der Kauftag nur angenommen. Dividenden aus der Zeit davor fehlen deshalb.</p></section>' : ''}`;
}
// Volle Monate seit dem ersten Kauf, mindestens einer
const monate = () => Math.max(1, (TAG(heute) - TAG(ersterKauf(ids()) || heute)) / 30.4375);
const jeMonat = (l) => M.map((m, i) => sum(imMonat(l, i + 1)));
// P Werte mit ihrer Dividende, absteigend; g Dividenden des Jahres; wert Depotwert
function abhaengigTeil(P, g, wert) {
  const G = g || 1,
    top = P[0],
    bm = Math.max(0.001, ...P.map((p) => Math.max(p.div / G, p.v / wert)));
  return `<section><h2>Wie abhängig bist du von einzelnen Werten?</h2><p class="les">Fällt die Dividende von ${esc(top.w.n)} aus, fehlen dir ${eur(top.div, 0)} oder ${PZ(top.div / G, 0)}.</p>
  ${P.filter((p) => p.div > 0 || p.v > 0)
    .map(
      (p) =>
        `<button class="bz" data-a="det" data-v="dw|${esc(p.id)}"><span>${esc(p.w.n)}</span><b>${PZ(p.div / G)}</b><i style="width:${(p.div / G / bm) * 100}%${fb(p.id)}" title="Anteil an der Dividende ${PZ(p.div / G)}"></i><i class="g" style="width:${(p.v / wert / bm) * 100}%" title="Anteil am Depotwert ${PZ(p.v / wert)}"></i></button>`,
    )
    .join('')}
  <div class="leg"><span><i style="background:var(--akz)"></i>Anteil an der Dividende</span><span><i style="background:var(--grau)"></i>Anteil am ${depotwertWort()}</span></div></section>`;
}
function gleichmaessigTeil(L, g) {
  const mo = jeMonat(L),
    mm = Math.max(1, ...mo),
    best = mo.indexOf(Math.max(...mo)),
    tief = mo.indexOf(Math.min(...mo));
  return `<section><h2>Wie gleichmäßig kommt das Geld?</h2><p class="les">Am meisten kommt im ${M[best]} (${eur(mo[best], 0)}), am wenigsten im ${M[tief]} (${eur(mo[tief], 0)}).</p>
  <div class="ms">${mo
    .map(
      (v, i) =>
        `<button data-a="det" data-v="mo|${i + 1}" aria-label="${M[i]}: ${eur(v, 0)}" title="${M[i]}: ${eur(v, 0)}">${stapel(
          imMonat(L, i + 1),
          mm,
          180,
        )}</button>`,
    )
    .join(
      '',
    )}<u style="bottom:${(g / 12 / mm) * 180}px"></u></div><div class="mx">${M.map((m) => `<span>${m[0]}</span>`).join('')}</div>
  <div class="leg"><span><i style="height:0;border-radius:0;border-top:2px dashed var(--ann)"></i>Durchschnitt ${eur(g / 12, 0)}</span></div></section>`;
}
// Aufgelaufene Dividenden als Linie, VJ sind die Zahlungen des Vorjahres
function verlaufTeil(L, VJ, hat) {
  const J = S.jahr,
    lauf = (l) => {
      let s = 0;
      return jeMonat(l).map((v) => (s += v));
    },
    k1 = lauf(L),
    k0 = lauf(VJ),
    km = S.km ?? (J === DIESES ? +heute.slice(5, 7) - 1 : 11),
    kx = Math.max(1, k1[11], hat ? k0[11] : 0);
  const B = bildBreite(),
    X = (i) => 8 + i * ((B - 16) / 11),
    Yk = (v) => 170 - (v / kx) * 150,
    linie = (k) => k.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Yk(v).toFixed(1)).join('');
  const bild = [
    `<path d="M0 170H${B}" stroke="var(--rand)" stroke-width="1.5"/>`,
    hat && `<path d="${linie(k0)}" fill="none" stroke="var(--grau)" stroke-width="2" stroke-dasharray="5 4"/>`,
    `<path d="${linie(k1)}" fill="none" stroke="var(--akz)" stroke-width="2.5" stroke-linejoin="round"/>`,
    `<path d="M${X(km)} 12V170" stroke="var(--ann)" stroke-width="1.5"/>`,
    hat && `<circle cx="${X(km)}" cy="${Yk(k0[km])}" r="4" fill="var(--grau)"/>`,
    `<circle cx="${X(km)}" cy="${Yk(k1[km])}" r="5" fill="var(--akz)" stroke="var(--bg)" stroke-width="2"/>`,
    ...M.map(
      (m, i) =>
        `<text x="${X(i)}" y="190" text-anchor="middle">${m[0]}</text><rect data-a="km" data-v="${i}" x="${X(i) - (B - 16) / 22}" y="0" width="${(B - 16) / 11}" height="196" fill="transparent" style="cursor:pointer"/>`,
    ),
  ];
  return `<section><h2>Wie läuft das Jahr?</h2><p class="les">Bis Ende ${M[km]}: <b>${eur(k1[km], 0)}</b>${hat ? `, ein Jahr zuvor ${eur(k0[km], 0)}` : ''}. Tippe auf einen Monat.</p>
  <svg class="ku" viewBox="0 0 ${B} 196" role="img" aria-label="Aufgelaufene Dividenden ${J}: ${eur(k1[11], 0)} bis Dezember${hat ? `, Vorjahr ${eur(k0[11], 0)}` : ''}">${bild.filter(Boolean).join('')}</svg>
  <div class="leg"><span><i style="background:var(--akz);height:4px"></i>${J}</span>${hat ? `<span><i style="height:0;border-radius:0;border-top:2px dashed var(--grau)"></i>${J - 1}</span>` : ''}</div><button class="b" data-a="det" data-v="bis|${km}" style="margin-top:12px">Bis ${M[km]} aufschlüsseln</button></section>`;
}
const woherTeil = (P, L) => `<section><h2>Woher kommt das Geld?</h2>${wahl(
  'auf',
  'Aufteilung',
  S.auf === 'w' ? 'w' : 'b',
  [
    ['b', 'Branche'],
    ['w', 'Währung'],
  ],
  'margin-bottom:12px',
)}
  ${kacheln(
    gruppenK(S.auf === 'w' ? nachZahlwaehrung(P, L) : P, S.auf === 'w' ? 'w' : 'b', 'div', 'dg', (v) => eur(v, 0)),
    300,
  )}</section>`;
// Dividende je Aktie gegen das Jahr davor, links gekürzt, rechts erhöht
function erhoehtTeil(P) {
  const wj = Math.max(S.jahr, J0 + 1),
    je = (id, j) => imJahr(termine(id), j).reduce((a, t) => a + (t.p ?? t.dps), 0);
  // nur Aktien, die in beiden Jahren vergleichbar sind und im ersten etwas gezahlt haben
  const W = P.filter((p) => gehalten(p.id, wj) && jahrKomplett(p.id, wj - 1) && je(p.id, wj - 1) > 0)
    .map((p) => {
      return { n: p.w.n, id: p.id, v: je(p.id, wj) / je(p.id, wj - 1) - 1 };
    })
    .sort((a, b) => b.v - a.v);
  const neg = Math.max(0, ...W.map((x) => -x.v)),
    po = Math.max(0, ...W.map((x) => x.v)),
    sp = neg + po || 1,
    auf = W.filter((x) => x.v > 0.0005).length,
    ab = W.filter((x) => x.v < -0.0005).length;
  const zeile = (x) => {
    const runter = x.v < 0,
      hinweis = HIN[x.id + wj] ? `<br><span class="mu">${esc(HIN[x.id + wj])}</span>` : '',
      mitte = `<i style="left:${(neg / sp) * 100}%;width:1.5px;background:var(--rand);border-radius:0;top:-5px;bottom:-5px"></i>`,
      balken = `<i style="${runter ? 'right' : 'left'}:${((runter ? po : neg) / sp) * 100}%;width:${(Math.abs(x.v) / sp) * 100}%;background:var(${runter ? '--ann' : '--akz'})${fb(x.id)}"></i>`;
    return `<button class="dv" data-a="det" data-v="je|${esc(x.id)}"><span>${esc(x.n)}${hinweis}</span><div style="border:0">${mitte}${balken}</div><b>${Math.abs(x.v) < 0.0005 ? '0 %' : VZ(x.v)}</b></button>`;
  };
  return `<section><h2>Wer erhöht, wer kürzt?</h2><p class="les">Dividende je Aktie ${wj} gegenüber ${wj - 1}, ohne Währungseffekt: ${auf} höher, ${ab} niedriger, ${W.length - auf - ab} gleich.</p>
  ${W.map(zeile).join('')}</section>`;
}
const ueb = (w) =>
  `<div class="warn"><b>${esc(w.n)} könnte übernommen werden.</b><span>${esc(w.gtext)}${w.gebot ? ` Das wären rund ${eur(w.gebot)} je Aktie.` : ''}</span>${w.ab ? `<label class="sch"><input type="checkbox" id="uebs" ${E.ueb ? 'checked' : ''}>Mit Übernahme rechnen</label>` : ''}</div>`;

function zeig() {
  // gesperrt: auch ein laufender Abgleich mit Airtable zeichnet nichts
  if (ZU) return;
  farben();
  gezeigt(zeichne);
}
function zeichne() {
  einmessen();
  RESTE = [];
  const A = alle(),
    alt = nochGeschaetzt(A),
    kurstag = kurstage().neu;
  $('#m').innerHTML =
    (NEU
      ? `<section class="ganz fl"><span>Version ${esc(NEU)} der App ist da.</span><button class="b v" data-a="app">Aktualisieren</button></section>`
      : '') +
    (E.eins ? '<p class="mu ganz">Ansicht mit je einer Aktie pro Firma, nicht das echte Depot.</p>' : '') +
    (meldung ? `<p class="mu ganz" role="status">${esc(meldung)}</p>` : '') +
    // verworfene Änderungen stehen oben, bis sie bestätigt sind
    (VERLOREN.length
      ? `<section class="ganz" role="alert"><p>${VERLOREN.map(esc).join('<br>')}</p><button class="b" data-a="gelesen" style="margin-top:10px">Verstanden</button></section>`
      : '') +
    (kurstag && TAG(heute) - TAG(kurstag) > 7
      ? `<p class="mu ganz">Die Kurse sind vom ${tagLang(kurstag)}. Der tägliche Abruf bei GitHub läuft anscheinend nicht.</p>`
      : '') +
    (!DATEN && !TOKEN ? erst : ids().length || gemerkt().length || S.tab === 'suche' ? V[S.tab](A) : leer) +
    (DATEN && fehlt()
      ? `<p class="mu ganz">${fehlt()} deiner Werte stehen nicht in der Tabelle „Aktien“ und fehlen hier.</p>`
      : '') +
    (VERWAIST
      ? `<p class="mu ganz">${VERWAIST} Zeilen in „Dividenden“ passen zu keiner Aktie und zählen nicht mit.</p>`
      : '') +
    (alt.length
      ? `<p class="mu ganz">Bei ${alt.length === 1 ? 'einer gezahlten Dividende' : `${alt.length} gezahlten Dividenden`} steht in Airtable noch die Schätzung statt des echten Betrags: ${[...new Set(alt.map((z) => esc(holeWert(z.id).n)))].join(', ')}.</p>`
      : '') +
    (UNLESBAR > 0
      ? `<p class="mu ganz">${UNLESBAR} Zeilen in „Transaktionen“ sind unvollständig und zählen nicht mit.</p>`
      : '') +
    (OFFEN.length && !laden
      ? `<p class="mu ganz">${OFFEN.length === 1 ? 'Eine Änderung ist' : OFFEN.length + ' Änderungen sind'} noch nicht in Airtable gespeichert. Die App versucht es beim nächsten Öffnen wieder.</p>`
      : '') +
    (speicher ? `<p class="mu ganz">${speicher}</p>` : '');
  $('#n').innerHTML = [
    ['start', 'Übersicht'],
    ['kalender', 'Kalender'],
    ['depot', 'Depot'],
    ['analyse', 'Analyse'],
    ['ausblick', 'Ausblick'],
    ['dash', 'Dashboards'],
  ]
    .map(
      ([k, n]) =>
        `<button data-a="tab" data-v="${k}" ${k === S.tab || (k === 'depot' && ['wert', 'bericht', 'plan', 'suche'].includes(S.tab)) || (k === 'start' && S.tab === 'news') ? 'aria-current="page"' : ''}>${zeichenFuer(k)}${n}</button>`,
    )
    .join('');
  verteilen();
  // gewähltes Jahr in die Mitte, Säulen auf die neuesten Jahre
  document.querySelectorAll('#m .roll').forEach((e) => {
    const b = e.querySelector(`[data-a=jahr][data-v="${S.jahr}"]`) || e.querySelector('[aria-pressed=true]');
    e.scrollLeft = e.matches('.ende') || !b ? e.scrollWidth : b.offsetLeft - (e.clientWidth - b.offsetWidth) / 2;
  });
  document.documentElement.classList.toggle('hell', E.modus === 'hell');
  document.documentElement.classList.toggle('dunkel', E.modus === 'dunkel');
  $('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}
