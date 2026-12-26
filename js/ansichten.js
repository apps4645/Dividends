'use strict';
// Gemeinsame Bausteine und die Ansichten Analyse, Ausblick und Aktie. Übersicht, Kalender und Depot stehen in mosaik.js.

// ---- Ansichten ----
// Umschalter: Klick-Aktion, Beschriftung für Vorleseprogramme, gewählter Wert, [[Wert, Name], …]
const wahl = (aktion, was, gewaehlt, liste, stil = '') =>
  `<div class="jahre${liste.length > 6 ? ' roll' : ''}" role="group" aria-label="${was}"${stil && ` style="${stil}"`}>${liste.map(([v, n]) => `<button type="button" data-a="${aktion}" data-v="${v}" aria-pressed="${v === gewaehlt}">${n}</button>`).join('')}</div>`;
const bn = () =>
  wahl('bn', 'Brutto oder netto', S.netto ? 1 : '', [
    ['', 'Brutto'],
    [1, 'Netto'],
  ]);
const JAHRE = () => Array.from({ length: J1 - J0 + 1 }, (_, i) => J0 + i);
// Säulen je Jahr mit den Jahreszahlen darunter, frühere Jahre erreicht man durch Wischen
const jahrSaeulen = (saeulen, Y = JAHRE()) =>
  `<div class="roll ende" tabindex="0" aria-label="Säulen je Jahr"><div class="sb">${saeulen.join('')}</div><div class="sbx">${Y.map((y) => `<span>${y}</span>`).join('')}</div></div>${legende()}${Y.length > 5 ? '<p class="mu">Für frühere Jahre nach rechts wischen.</p>' : ''}`;
// „Gesamt“ zählt alles vom ersten Kauf bis heute. Kalender und Aktienseite zeigen immer ein Jahr.
const gesamt = () => S.gesamt && ['start', 'analyse', 'depot'].includes(S.tab);
const imZeitraum = (A) => A.filter((z) => (gesamt() ? z.st === 'paid' : z.pay.startsWith(S.jahr)));
const jahre = () =>
  wahl('jahr', 'Zeitraum', gesamt() ? 'alle' : S.jahr, [['alle', 'Gesamt'], ...JAHRE().map((j) => [j, j])]);
const seitKauf = () => {
  const d = ersterKauf(ids());
  return `Vom ersten Kauf im ${M[d.slice(5, 7) - 1]} ${d.slice(0, 4)} bis heute, bei verkauften Aktien bis zum Verkauf.`;
};
const zz = (z, l) =>
  `<button class="zeile" data-a="wert" data-v="${esc(z.id)}"><span>${pkt(z.id)}${esc(holeWert(z.id).n)}<br><span class="mu">${dat(z.pay, l)}, ${WORT[z.st]}, ${de(z.s_, 0)} × ${de(z.dps, 3)} €</span></span><b>${eur(z.v)}</b></button>`;
const leer = `<section class="ganz"><h1>Noch keine Käufe</h1><p style="margin:10px 0 16px">Trag deinen ersten Kauf ein, dann erscheinen hier deine Dividenden.</p><button class="b v" data-a="neu">Kauf eintragen</button></section>`;
const erst = `<section class="ganz"><h1>Einmal einrichten</h1><p style="margin:10px 0 16px">Diese App lädt Depot, Kurse und Dividenden aus deiner privaten Airtable-Base. Dafür braucht sie einmal deinen Airtable-Schlüssel. Er bleibt auf diesem Gerät.</p><button class="b v" data-a="ein">Schlüssel eintragen</button></section>`;
const legende = () =>
  '<div class="leg"><span><i class="ges" style="background-color:var(--grau)"></i>gestreift: geschätzt</span>';
const steuerTeil = (L) =>
  `<section><h2>Steuern ${gesamt() ? 'insgesamt' : S.jahr}</h2>${[['Dividenden brutto', 'brutto', 1], ['davon steuerfrei durch Pauschbetrag', 'frei', 1], ...(sum(L, 'teil') ? [['davon steuerfrei bei Fonds (Teilfreistellung)', 'teil', 1]] : []), ...(sum(L, 'quelle') ? [['Quellensteuer im Ausland, 15 %', 'quelle', -1]] : []), [sum(L, 'quelle') ? 'Kapitalertragsteuer, Rest auf 25 %' : 'Kapitalertragsteuer, 25 %', 'kest', -1], ['Solidaritätszuschlag, 5,5 % davon', 'soli', -1], ...(E.ki ? [['Kirchensteuer, ' + de(E.ki * 100, 0) + ' %', 'kirche', -1]] : [])].map(([n, q, f]) => `<div class="zeile"><span>${n}</span><span>${f < 0 && sum(L, q) ? '− ' : ''}${eur(sum(L, q))}</span></div>`).join('')}<div class="zeile"><b>Netto</b><b>${eur(sum(L, 'netto'))}</b></div><button class="b" data-a="ein">Steuern einstellen</button></section>`;
const rechenTeil = () =>
  `<section><h2>Womit gerechnet wird</h2><p class="mu">Gezahlte Dividenden sind mit dem Wechselkurs vom Zahltag umgerechnet, alles andere mit den heutigen EZB-Kursen: ${KURSINFO}. Deine Bank nimmt leicht andere Kurse.${!gesamt() && K.some((k) => k.an && k.d.slice(0, 4) >= S.jahr) ? ` Für ${S.jahr} fehlen Dividenden, weil der Kauftag einiger Aktien nicht bekannt und später angenommen ist.` : angenommen() ? ' Bei einigen Käufen ist der Kauftag angenommen.' : ''}${angenommen() ? ' Tippe im Depot auf einen Wert, um das zu ändern.' : ''}</p></section>`;
Object.assign(V, {
  ausblick(A) {
    const Y = JAHRE(),
      G = Y.map((y) => A.filter((z) => z.pay.startsWith(y))),
      mx = Math.max(1, ...G.map((l) => sum(l)));
    const dieses = Math.min(J1, Math.max(J0, +heute.slice(0, 4))),
      v = sum(G[dieses - J0]),
      x = sum(G[J1 - J0]);
    return `<section><div class="fl"><div><h1>${eur(x, 0)} im Jahr ${J1}</h1><p>${dieses === J1 ? 'Weiter reichen die Schätzungen noch nicht.' : `${dieses} sind es ${eur(v, 0)}.`}</p></div>${bn()}</div></section>
  <section>${jahrSaeulen(
    G.map((l, i) => `<button data-a="det" data-v="yr|${Y[i]}">${eur(sum(l), 0)}${stapel(l, mx, 164)}</button>`),
  )}</section>
  <section><h2>Je Wert</h2><div class="roll ende" tabindex="0" aria-label="Dividenden je Wert und Jahr"><div class="sbx"><b style="display:contents">${Y.map((y) => `<span>${y}</span>`).join('')}</b></div>${ids()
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
      L = A.filter((z) => z.pay.startsWith(J)),
      VJ = A.filter((z) => z.pay.startsWith(J - 1)),
      g = sum(L),
      vg = sum(VJ),
      hat = J > J0 && vg > 0;
    const P = ids()
        .map((id) => ({ id, ...pos(id), div: sum(L.filter((z) => z.id === id)) }))
        .sort((a, b) => b.div - a.div),
      wert = sum(P, 'v') || 1,
      drei = sum(P.slice(0, 3), 'div');
    return `<section class="ganz">${anaTab()}<div style="margin-bottom:14px">${jahre()}</div><div class="fl" style="margin-bottom:14px"><h1>Dividenden ${J}</h1>${bn()}</div>
  <div class="kz"><button data-a="det" data-v="mon|">Im Schnitt pro Monat<b>${eur(g / 12, 0)}</b></button><button data-a="det" data-v="ren|">Dividendenrendite auf den Depotwert<b>${PZ(g / wert)}</b></button><button data-a="det" data-v="vj|">Gegenüber ${J - 1}<b>${hat ? VZ(g / vg - 1) : '–'}</b></button><button data-a="det" data-v="top|">Anteil der größten drei<b>${PZ(drei / (g || 1), 0)}</b></button></div><p class="mu" style="margin-top:8px">Tippe auf Zahlen und Balken, um zu sehen, wie sie sich zusammensetzen.</p></section>
  ${abhaengigTeil(P, g, wert)}
  ${gleichmaessigTeil(L, g)}
  ${verlaufTeil(L, VJ, hat)}
  ${woherTeil(P)}
  ${erhoehtTeil(P)}
  ${angenommen() ? '<section class="ganz"><p class="mu">Bei einigen Aktien ist der Kauftag nur angenommen. Vergleiche mit früheren Jahren können deshalb abweichen.</p></section>' : ''}`;
  },
  wert(A) {
    const id = S.wert,
      w = holeWert(id);
    if (!w) {
      S.tab = 'depot';
      return V.depot(A);
    }
    const p = pos(id),
      T = termine(id),
      Z = A.filter((z) => z.id === id),
      Y = jahreVon(id),
      js = Y.map((y) => T.filter((t) => t.pay.startsWith(y))),
      oft = imJahr(T, heute.slice(0, 4)).length,
      h = (l) => l.reduce((a, t) => a + t.dps, 0),
      mx = Math.max(0.01, ...js.map(h));
    const nJ = (l) => l.filter((z) => z.pay.startsWith(S.jahr)),
      vor = (js[S.jahr - J0] ? h(js[S.jahr - J0]) : 0) * teilNetto(nJ(Z), nJ(A));
    return `<section class="ganz kopf" style="${fb(id).slice(1)}"><div class="fl"><button class="b" data-a="tab" data-v="depot">‹ Depot</button>${w.profil ? `<button class="b info" data-a="det" data-v="firma|${esc(id)}" aria-label="Über ${esc(w.n)}">i</button>` : ''}</div><h1 style="margin-top:14px">${esc(w.n)}</h1>${w.isin ? `<p class="mu">${esc(w.isin)}${w.wkn ? `, WKN ${esc(w.wkn)}` : ''}, ${!(p.s > 0) ? 'verkauft' : oft ? `zahlt ${{ 1: 'einmal', 2: 'zweimal', 4: 'viermal' }[oft] || oft + '-mal'} im Jahr` : 'zahlt keine Dividende'}</p>` : ''}</section>
  ${p.s > 0 ? bestandTeil(p, vor, jahrKomplett(id, S.jahr)) : verkauftKopf(id)}
  ${tilgungTeil(id, p.s > 0)}
  ${renditeTeil(id, p.s > 0)}
  ${newsWert(id)}
  <section><h2>Dividende je Aktie in €, brutto</h2>${jahrSaeulen(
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
  )}${w.info ? `<p class="mu" style="margin-top:12px">${esc(w.info)}</p>` : ''}</section>
  ${WERTE[id]?.gtext ? `<section>${ueb(WERTE[id])}</section>` : ''}
  ${kaeufeTeil(id)}
  ${zahlungenTeil(T, Z, Y)}`;
  },
});
// ---- Analyse der Dividenden, ein Abschnitt je Funktion ----
// Säulen je Jahr bis zum nächsten Jahr, darüber Pfeile mit der Veränderung zum Vorjahr. A sind alle Zahlungen, auch erwartete.
function wachstumTeil(A) {
  const dieses = +heute.slice(0, 4),
    BREIT = 71,
    HOCH = 256,
    Y = JAHRE().filter((y) => y <= dieses + 1),
    je = Y.map((y) => A.filter((z) => z.pay.startsWith(y))),
    v = je.map((l) => sum(l)),
    mx = Math.max(1, ...v),
    saeule = je.map((l) => stapel(l, mx, 150)),
    wuchs = v.map((x, i) => (i && v[i - 1] > 0 && x > 0 ? x / v[i - 1] - 1 : null)),
    // Mitte jeder Säule und Oberkante ihrer Beschriftung, zwischen den Teilen einer Säule sind 2 px Abstand
    mitte = (i) => i * BREIT + BREIT / 2,
    oben = v.map((x, i) => HOCH - (x / mx) * 150 - (saeule[i].match(/<i /g) || []).length * 2 - 22);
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
    prognose = Y.at(-1) > dieses;
  return `<section><h2>Wie viel kam in welchem Jahr?</h2><p class="les">Die Pfeile zeigen die Veränderung zum Vorjahr, ${bnWort()}.${offen > 0 ? ` In ${dieses} sind ${eur(offen, 0)} enthalten, die noch kommen.` : ''}${prognose ? ` ${dieses + 1} ist eine Prognose mit deinen heutigen Stückzahlen.` : ''}</p>
  <div class="roll ende" tabindex="0" aria-label="Dividenden je Jahr"><div class="wt" style="width:${Y.length * BREIT}px"><svg viewBox="0 0 ${Y.length * BREIT} ${HOCH}" width="${Y.length * BREIT}" height="${HOCH}" aria-hidden="true">${wuchs.map(pfeil).join('')}</svg><div class="sb" style="height:${HOCH}px">${Y.map(knopf).join('')}</div><div class="sbx">${Y.map((y) => `<span>${y}${y > dieses ? '<br>Prognose' : ''}</span>`).join('')}</div></div></div>${prognose ? legende() : ''}${Y.length > 5 ? '<p class="mu">Für frühere Jahre nach rechts wischen.</p>' : ''}</section>`;
}
// Alles seit dem ersten Kauf: A sind alle Zahlungen, L nur die schon gezahlten
function gesamtAna(A, L) {
  const g = sum(L),
    G = g || 1,
    Y = JAHRE().filter((y) => y <= +heute.slice(0, 4)),
    P = ids()
      .map((id) => ({ id, ...pos(id), div: sum(L.filter((z) => z.id === id)) }))
      .filter((p) => p.div > 0)
      .sort((a, b) => b.div - a.div),
    je = Y.map((y) => L.filter((z) => z.pay.startsWith(y))),
    best = je.reduce((a, l, i) => (sum(l) > sum(je[a]) ? i : a), 0);
  return `<section class="ganz">${anaTab()}<div style="margin-bottom:14px">${jahre()}</div><div class="fl" style="margin-bottom:8px"><h1>Dividenden gesamt</h1>${bn()}</div><p class="les">${seitKauf()}</p>
  <div class="kz"><button data-a="det" data-v="yrs|">Gezahlt, ${bnWort()}<b>${eur(g, 0)}</b></button><button data-a="det" data-v="mon|">Im Schnitt pro Monat<b>${eur(g / monate(), 0)}</b></button><button data-a="det" data-v="yr|${Y[best]}">Bestes Jahr<b>${Y[best]}</b></button><button data-a="det" data-v="top|">Anteil der größten drei<b>${PZ(sum(P.slice(0, 3), 'div') / G, 0)}</b></button></div></section>
  ${wachstumTeil(A)}
  <section><h2>Wer hat am meisten gezahlt?</h2>${P.map((p) => `<button class="bz" data-a="det" data-v="dw|${esc(p.id)}"><span>${esc(p.w.n)}<small>${PZ(p.div / G)} davon${p.s > 0 ? '' : ', verkauft'}</small></span><b>${eur(p.div, 0)}</b><i style="width:${(p.div / P[0].div) * 100}%${fb(p.id)}"></i></button>`).join('')}</section>
  ${woherTeil(P)}
  ${angenommen() ? '<section class="ganz"><p class="mu">Bei einigen Aktien ist der Kauftag nur angenommen. Dividenden aus der Zeit davor fehlen deshalb.</p></section>' : ''}`;
}
// Volle Monate seit dem ersten Kauf, mindestens einer
const monate = () => Math.max(1, (TAG(heute) - TAG(ersterKauf(ids()))) / 30.4375);
const jeMonat = (l) => M.map((m, i) => sum(l.filter((z) => +z.pay.slice(5, 7) === i + 1)));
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
  <div class="leg"><span><i style="background:var(--akz)"></i>Anteil an der Dividende</span><span><i style="background:var(--grau)"></i>Anteil am Depotwert</span></div></section>`;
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
          L.filter((z) => +z.pay.slice(5, 7) === i + 1),
          mm,
          180 - 6,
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
    km = S.km ?? (J === +heute.slice(0, 4) ? +heute.slice(5, 7) - 1 : 11),
    kx = Math.max(1, k1[11], hat ? k0[11] : 0);
  const X = (i) => 8 + i * (334 / 11),
    Yk = (v) => 170 - (v / kx) * 150,
    linie = (k) => k.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Yk(v).toFixed(1)).join('');
  const bild = [
    '<path d="M0 170H350" stroke="var(--rand)" stroke-width="1.5"/>',
    hat && `<path d="${linie(k0)}" fill="none" stroke="var(--grau)" stroke-width="2" stroke-dasharray="5 4"/>`,
    `<path d="${linie(k1)}" fill="none" stroke="var(--akz)" stroke-width="2.5" stroke-linejoin="round"/>`,
    `<path d="M${X(km)} 12V170" stroke="var(--ann)" stroke-width="1.5"/>`,
    hat && `<circle cx="${X(km)}" cy="${Yk(k0[km])}" r="4" fill="var(--grau)"/>`,
    `<circle cx="${X(km)}" cy="${Yk(k1[km])}" r="5" fill="var(--akz)" stroke="var(--bg)" stroke-width="2"/>`,
    ...M.map(
      (m, i) =>
        `<text x="${X(i)}" y="190" text-anchor="middle">${m[0]}</text><rect data-a="km" data-v="${i}" x="${X(i) - 15}" y="0" width="30" height="196" fill="transparent" style="cursor:pointer"/>`,
    ),
  ];
  return `<section><h2>Wie läuft das Jahr?</h2><p class="les">Bis Ende ${M[km]}: <b>${eur(k1[km], 0)}</b>${hat ? `, ein Jahr zuvor ${eur(k0[km], 0)}` : ''}. Tippe auf einen Monat.</p>
  <svg class="ku" viewBox="0 0 350 196" role="img" aria-label="Aufgelaufene Dividenden ${J}: ${eur(k1[11], 0)} bis Dezember${hat ? `, Vorjahr ${eur(k0[11], 0)}` : ''}">${bild.filter(Boolean).join('')}</svg>
  <div class="leg"><span><i style="background:var(--akz);height:4px"></i>${J}</span>${hat ? `<span><i style="height:0;border-radius:0;border-top:2px dashed var(--grau)"></i>${J - 1}</span>` : ''}</div><button class="b" data-a="det" data-v="bis|${km}" style="margin-top:12px">Bis ${M[km]} aufschlüsseln</button></section>`;
}
const woherTeil = (P) => `<section><h2>Woher kommt das Geld?</h2>${wahl(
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
    gruppenK(P, S.auf === 'w' ? 'w' : 'b', 'div', 'dg', (v) => eur(v, 0)),
    300,
  )}</section>`;
// Dividende je Aktie gegen das Jahr davor, links gekürzt, rechts erhöht
function erhoehtTeil(P) {
  const wj = Math.max(S.jahr, J0 + 1),
    je = (id, j) =>
      termine(id)
        .filter((t) => t.pay.startsWith(j))
        .reduce((a, t) => a + (t.p ?? t.dps), 0);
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
// ---- Seite einer Aktie, ein Abschnitt je Funktion ----
// Wie viel vom Geld für alle Käufe schon als Dividende zurückgekommen ist
function tilgungTeil(id, imDepot) {
  if (herkunft(id)) return '';
  const e = ertrag(id, 'k'),
    teil = e ? e.div / e.ein : 0,
    offen = e ? e.ein - e.div : 0;
  return `<section><div class="fl" style="margin-bottom:8px"><h2 style="margin:0">Durch Dividenden getilgt</h2>${bn()}</div>${
    e
      ? `<div class="gross">${PZ(teil)}</div><div class="tilgung"><i style="width:${Math.min(100, teil * 100)}%${fb(id)}"></i></div><p>${eur(e.div, 0)} von ${eur(e.ein, 0)} Kaufwert sind ${bnWort()} schon als Dividende zurück. ${offen <= 0 ? 'Der Kauf ist damit ganz bezahlt.' : imDepot ? `Es fehlen noch ${eur(offen, 0)}.` : 'Weitere Dividenden kommen nach dem Verkauf nicht dazu.'}</p>${imDepot && K.some((k) => k.w === id && k.art === 'v') ? '<p class="mu">Gezählt sind alle Käufe, auch die inzwischen verkauften Aktien.</p>' : ''}`
      : '<p class="mu">Dafür fehlt der Kaufkurs.</p>'
  }</section>`;
}
// Seite einer abgespaltenen Aktie: ihr eigenes Ergebnis und wo es mitzählt
function abspaltTeil(id, von) {
  const b = bilanz([id], grundlage()),
    zeile = (n, v) => `<div class="zeile"><span>${n}</span><span>${VE(v, 2)}</span></div>`;
  return `<section><div class="fl" style="margin-bottom:8px"><h2 style="margin:0">Total Return</h2>${bn()}</div><div class="gross">${VE(b.ges, 0)}</div><p class="les" style="margin:8px 0">Diese Aktien kamen durch eine Abspaltung ohne Kaufpreis zu dir. Alles daraus ist Gewinn und zählt bei ${esc(holeWert(von).n)} mit.</p>${b.erloes ? zeile('Erlös aus Verkäufen', b.erloes) : ''}${b.v ? zeile('Wert heute', b.v) : ''}${zeile(`Gezahlte Dividenden ${bnWort()}`, b.div)}${stZeile(b.st, 2)}<button class="b" data-a="wert" data-v="${esc(von)}" style="margin-top:12px">${esc(holeWert(von).n)} öffnen</button></section>`;
}
function renditeTeil(id, imDepot) {
  const von = herkunft(id);
  if (von) return abspaltTeil(id, von);
  const G = grundlage(),
    k = ertrag(id, 'k', G),
    j = ertrag(id, 'j', G),
    pa = k ? proJahr([id], G) : null,
    zeile = (n, v) => `<div class="zeile"><span>${n}</span><span>${v}</span></div>`;
  const kt = k && kursTeile(k);
  const teile = !k
    ? '<p class="mu" style="margin-top:12px">Für den Wert seit Kauf fehlt der Kaufkurs.</p>'
    : [
        `<div class="zeile" style="margin-top:12px"><span>Kaufwert</span><span>${eur(k.ein)}</span></div>`,
        kt.erloes > 0 ? zeile('Verkaufswert', eur(kt.erloes)) : '',
        imDepot ? zeile('Wert heute', eur(kt.v)) : '',
        zeile(
          imDepot
            ? `${kt.selbst < 0 ? 'Kursverlust' : 'Kursgewinn'} seit Kauf`
            : kt.selbst < 0
              ? 'Verkaufsverlust'
              : 'Verkaufsgewinn',
          VE(kt.selbst, 2),
        ),
        ...kt.ab.map((a) => zeile(`Abspaltung ${esc(a.n)}`, VE(a.kurs, 2))),
        zeile(`Gezahlte Dividenden ${bnWort()}`, VE(k.div, 2)),
        stZeile(k.st, 2),
        `<div class="zeile"><b>Zusammen</b><b>${VE(k.ges, 2)}</b></div>`,
        zeile('Gesamtrendite', VZ(k.pz)),
        pa == null ? '' : zeile('Rendite pro Jahr', VZ(pa)),
        trHinweis('k', [], id),
      ].join('');
  return `<section><div class="fl" style="margin-bottom:8px"><h2 style="margin:0">Total Return</h2>${bn()}</div><div class="kz"><button data-a="det" data-v="trk|${esc(id)}">Seit Kauf<b>${k ? VZ(k.pz) : 'offen'}</b></button>${imDepot ? `<button data-a="det" data-v="trj|${esc(id)}">Ein Jahr<b>${j ? VZ(j.pz) : 'offen'}</b></button>` : ''}</div>${teile}</section>`;
}
function kaeufeTeil(id) {
  const zeile = (k) =>
    `<button class="zeile" data-a="edit" data-v="${esc(k.id)}"><span>${dat(k.d, 1)}${k.an ? ' (angenommen)' : ''}<br><span class="mu">${k.art === 'v' ? 'Verkauf, ' : ''}${de(k.s, k.s % 1 ? 2 : 0)} Stück${k.k > 0 ? ' zu ' + eur(k.k, k.k < 10 ? 3 : 2) : herkunft(k.w) ? ', durch Abspaltung' : ', Kaufkurs fehlt'}</span></span><b>Ändern</b></button>`;
  const l = K.filter((k) => k.w === id)
      .sort((a, b) => b.d.localeCompare(a.d))
      .map(zeile),
    alles = l.join('');
  return `<section><h2>Käufe und Verkäufe</h2>${l.length > 4 ? `<details>${klapp(`${l.length} Einträge ansehen`)}${alles}</details>` : alles}</section>`;
}
const klapp = (t) =>
  `<summary style="min-height:44px;padding:10px 0;font-weight:700;border-top:1px solid var(--ln)">${t}</summary>`;
// T alle Termine der Aktie, Z die eigenen Zahlungen daraus
function zahlungenTeil(T, Z, Y) {
  const zeile = (t) => {
    const z = Z.find((q) => q.pay === t.pay && q.ex === t.ex && q.dps === t.dps),
      krumm = t.u !== 'Pence' && +(t.p * 100).toFixed(4) % 1,
      betrag = t.p ? `${de(t.p, krumm ? 4 : 2)} ${t.u}, ` : '';
    return `<div class="zeile"><span>${dat(t.pay)}, ${WORT[status(t)]}<br><span class="mu">${betrag}Ex-Tag ${dat(t.ex)}</span></span><b>${z ? eur(z.v) : 'nicht im Depot'}</b></div>`;
  };
  const jahr = (y) =>
    `<details ${y === S.jahr ? 'open' : ''}>${klapp(`${y}: ${eur(sum(Z.filter((z) => z.pay.startsWith(y))))}`)}${T.filter(
      (t) => t.pay.startsWith(y),
    )
      .map(zeile)
      .join('')}</details>`;
  return `<section><h2>Alle Zahlungen, ${bnWort()}</h2>${[...Y].reverse().map(jahr).join('')}</section>`;
}
// Kacheln oben auf der Seite einer Aktie: [Name, Wert, Zusatz]
const kennKacheln = (l) =>
  `<section><div class="kachel">${l.map(([n, v, z]) => `<div>${n}<b>${v}</b>${z ? `<span class="mu">${z}</span>` : ''}</div>`).join('')}</div></section>`;
// je = Dividende je Aktie im gewählten Jahr, brutto oder netto; ganz = sind alle Zahlungen des Jahres bekannt
function bestandTeil(p, je, ganz) {
  const w = p.w,
    basis = kursJahr(w, S.jahr),
    boerse = w.u && w.u !== '€' ? `${de(w.kurs / FX[w.u])} ${w.u}` : '',
    name = (auf) => `Dividendenrendite ${S.jahr} auf ${auf}, ${bnWort()}`;
  return kennKacheln([
    ['Bestand', stk(p)],
    ['Ø Kaufkurs', p.ohne ? 'fehlt' : eur(p.c / p.s)],
    [
      'Aktueller Kurs',
      w.kurs ? eur(w.kurs) : 'fehlt',
      [boerse, w.tag && `vom ${dat(w.tag)}`].filter(Boolean).join(', '),
    ],
    ['Kaufwert', p.ohne ? 'fehlt' : eur(p.c)],
    [
      'Wert heute',
      w.kurs ? eur(p.v) : 'offen',
      w.kurs && p.c > 0 && !p.ohne && `${VZ(p.v / p.c - 1)} gegenüber Kaufwert`,
    ],
    [name('Kaufkurs'), p.ohne || !(p.c > 0) || !ganz ? 'offen' : PZ((je * p.s) / p.c)],
    [name(S.jahr < +heute.slice(0, 4) ? 'Jahresendkurs' : 'Kurs'), basis && ganz ? PZ(je / basis) : 'offen'],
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
    kurs = (q) => (q ? eur(q.wert / q.s) : 'fehlt'),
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
const ueb = (w) =>
  `<div class="warn"><b>${esc(w.n)} könnte übernommen werden.</b><span>${esc(w.gtext)}${w.gebot ? ` Das wären rund ${eur(w.gebot)} je Aktie.` : ''}</span>${w.ab ? `<label class="sch"><input type="checkbox" id="uebs" ${E.ueb ? 'checked' : ''}>Mit Übernahme rechnen</label>` : ''}</div>`;

function zeig() {
  farben();
  RESTE = [];
  const A = alle();
  $('#m').innerHTML =
    (NEU
      ? `<section class="ganz fl"><span>Version ${esc(NEU)} der App ist da.</span><button class="b v" data-a="app">Aktualisieren</button></section>`
      : '') +
    (meldung ? `<p class="mu ganz" role="status">${esc(meldung)}</p>` : '') +
    (KURSE.tag && TAG(heute) - TAG(KURSE.tag) > 7
      ? `<p class="mu ganz">Die Kurse sind vom ${tagLang(KURSE.tag)}. Der tägliche Abruf bei GitHub läuft anscheinend nicht.</p>`
      : '') +
    (!DATEN && !TOKEN ? erst : ids().length ? V[S.tab](A) : leer) +
    (DATEN && fehlt()
      ? `<p class="mu ganz">${fehlt()} deiner Werte stehen nicht in der Tabelle „Aktien“ und fehlen hier.</p>`
      : '') +
    (VERWAIST
      ? `<p class="mu ganz">${VERWAIST} Zeilen in „Dividenden“ passen zu keiner Aktie und zählen nicht mit.</p>`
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
  ]
    .map(
      ([k, n]) =>
        `<button data-a="tab" data-v="${k}" ${k === S.tab || (k === 'depot' && S.tab === 'wert') || (k === 'start' && S.tab === 'news') ? 'aria-current="page"' : ''}>${n}</button>`,
    )
    .join('');
  // gewähltes Jahr in die Mitte, Säulen auf die neuesten Jahre
  document.querySelectorAll('#m .roll').forEach((e) => {
    const b = e.querySelector(`[data-a=jahr][data-v="${S.jahr}"]`) || e.querySelector('[aria-pressed=true]');
    e.scrollLeft = e.matches('.ende') || !b ? e.scrollWidth : b.offsetLeft - (e.clientWidth - b.offsetWidth) / 2;
  });
  document.documentElement.classList.toggle('hell', E.modus === 'hell');
  document.documentElement.classList.toggle('dunkel', E.modus === 'dunkel');
  $('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}
