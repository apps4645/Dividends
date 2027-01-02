'use strict';
// Reiter „Dashboards“: Ansichten auf dieselben Zahlen, je eine Funktion, die rechnet, und eine, die zeichnet. „Investiert“ steht in investiert.js, „Depotstand“ in stand.js.

const DASH = [
  ['wuchs', 'Wachstum'],
  ['geld', 'Monatsgeld'],
  ['matrix', 'Matrix'],
  ['ernst', 'Ernstfall'],
  ['treppe', 'Treppen'],
  ['karte', 'Landkarte'],
  ['invest', 'Investiert'],
  ['stand', 'Depotstand'],
];
const dashKopf = (titel, text, schalter = bn()) =>
  `<div class="fl" style="margin-top:18px"><h1 style="font-size:28px">${titel}</h1>${schalter}</div><p class="les" style="margin:8px 0 0">${text}</p>`;
V.dash = (A) => {
  const d = DASH.some(([k]) => k === S.dash) ? S.dash : 'wuchs',
    [kopf, ...rest] = DASHBOARD[d](A);
  return `<section class="ganz"><div class="dreier">${wahl('dash', 'Dashboard', d, DASH)}</div>${kopf}</section>${rest.join('')}`;
};

// ---- Wachstum: Käufe, Erhöhungen, Kürzungen, Wechselkurse ----
const URSACHEN = [
  ['kauf', 'Käufe und Verkäufe', 'var(--akz)'],
  ['hoch', 'Erhöhungen der Firmen', 'var(--gut)'],
  ['runter', 'Kürzungen der Firmen', 'var(--ann)'],
  ['kurs', 'Wechselkurse', 'var(--grau)'],
];
const einJahrSpaeter = (tag) => +tag.slice(0, 4) + 1 + tag.slice(4);
// Was jeder Kauf und Verkauf ab „von“ und vor „bis“ an dieser Zahlung verändert hat, dps ist der Betrag je Aktie
const handelZwischen = (id, von, bis, dps) =>
  K.filter((k) => k.w === id && k.d >= von && k.d < bis).map((k) => ({ k, v: (k.art === 'v' ? -k.s : k.s) * dps }));
// Warum sich die Bruttodividende eines Jahres vom Vorjahr unterscheidet, je Aktie. Die vier Teile ergeben zusammen genau den Unterschied.
// Jede Zahlung wird mit der von vor einem Jahr verglichen. „handel“ teilt „kauf“ auf die einzelnen Käufe und Verkäufe auf. Erhöhungen, Kürzungen und Wechselkurse zählen nur für Stücke, die beide Male da waren.
function ursachen(j) {
  return ids().map((id) => {
    const u = { id, kauf: 0, hoch: 0, runter: 0, kurs: 0, handel: [] },
      [alt, neu] = [j - 1, j].map((y) =>
        imJahr(termine(id), y).map((t) => ({ ...t, p: t.p ?? t.dps, s_: Math.max(0, bestand(id, t.ex)) })),
      ),
      frei = new Set(alt),
      vonFirma = (b) => (firma += b);
    let firma = 0;
    for (const t of neu) {
      let q = null,
        abstand = 50;
      for (const x of frei) {
        const d = Math.abs(TAG(t.pay) - TAG(x.pay) - 365);
        if (d < abstand) [q, abstand] = [x, d];
      }
      if (!q) {
        // zusätzliche Zahlung: bei Stücken, die schon ein Jahr da sind, hat die Firma mehr gezahlt
        const da = Math.min(t.s_, Math.max(0, bestand(id, vorEinemJahr(t.ex))));
        vonFirma(da * t.dps);
        u.kauf += (t.s_ - da) * t.dps;
        if (t.s_ > da) u.handel.push(...handelZwischen(id, vorEinemJahr(t.ex), t.ex, t.dps));
        continue;
      }
      frei.delete(q);
      const da = Math.min(t.s_, q.s_),
        gleicheWaehrung = t.u === q.u && q.p > 0 && t.p > 0,
        zuAltemKurs = gleicheWaehrung ? (t.p * q.dps) / q.p : t.dps;
      const je = t.s_ > q.s_ ? t.dps : q.dps;
      u.kauf += (t.s_ - q.s_) * je;
      u.handel.push(...handelZwischen(id, q.ex, t.ex, je));
      vonFirma(da * (zuAltemKurs - q.dps));
      u.kurs += da * (t.dps - zuAltemKurs);
    }
    // Zahlung vom Vorjahr ohne Gegenstück: gestrichen, oder die Aktie war schon verkauft
    for (const q of frei) {
      const da = Math.min(q.s_, Math.max(0, bestand(id, einJahrSpaeter(q.ex))));
      vonFirma(-da * q.dps);
      u.kauf -= (q.s_ - da) * q.dps;
      if (q.s_ > da) u.handel.push(...handelZwischen(id, q.ex, einJahrSpaeter(q.ex), q.dps));
    }
    // je Aktie zählt das ganze Jahr: Verteilt eine Firma ihre Dividende nur anders, ist das weder Erhöhung noch Kürzung
    u[firma < 0 ? 'runter' : 'hoch'] = firma;
    return u;
  });
}
const wuchsJahre = (A) => JAHRE().filter((y) => y > J0 && y <= DIESES && sum(imJahr(A, y - 1), 'brutto') > 0);
const wuchsJahr = (Y) => (Y.includes(+S.wj) ? +S.wj : Y.at(-1));
function dashWuchs(A) {
  const Y = wuchsJahre(A),
    kopf = dashKopf('Woher kommt das Wachstum?', 'Was sich gegenüber dem Vorjahr verändert hat.');
  if (!Y.length) return [kopf, '<section><p class="mu">Dafür braucht es Dividenden aus zwei Jahren.</p></section>'];
  const j = wuchsJahr(Y),
    teile = (y) => {
      const l = ursachen(y);
      return Object.fromEntries(URSACHEN.map(([k]) => [k, sum(l, k)]));
    },
    alle_ = Y.map((y) => ({ y, ...teile(y), vor: sum(imJahr(A, y - 1), 'brutto') })),
    u = alle_.find((q) => q.y === j),
    [a, b] = [j - 1, j].map((y) => sum(imJahr(A, y))),
    // Netto kommt dazu, was die Steuern vom Unterschied wegnehmen
    steuer = S.netto ? b - a - URSACHEN.reduce((s, [k]) => s + u[k], 0) : 0,
    R = [
      ...URSACHEN.map(([k, n, c]) => ({ n, c, v: u[k], ziel: zuFenster('wu', k) })),
      ...(Math.abs(steuer) >= kleinst() ? [{ n: 'Steuern', c: 'var(--rand)', v: steuer }] : []),
    ],
    runter = Math.max(0, ...R.map((r) => -r.v)),
    hoch = Math.max(0, ...R.map((r) => r.v)),
    sp = runter + hoch || 1,
    reihe = (r) => {
      const innen = `<span>${r.n}</span><b>${Math.abs(r.v) < kleinst() ? eur(0, 0) : VE(r.v)}</b><div class="bahn"><i style="${r.v < 0 ? 'right' : 'left'}:${((r.v < 0 ? hoch : runter) / sp) * 100}%;width:${(Math.abs(r.v) / sp) * 100}%;background:${r.c}"></i><u style="left:${(runter / sp) * 100}%"></u></div>`;
      return r.ziel ? `<button class="bz" ${r.ziel}>${innen}</button>` : `<div class="bz">${innen}</div>`;
    },
    kraft = alle_.map((q) => ({ y: q.y, v: (q.hoch + q.runter) / q.vor })),
    ko = Math.max(0, ...kraft.map((q) => q.v)),
    ku = Math.max(0, ...kraft.map((q) => -q.v)),
    px = 90 / (ko + ku || 1),
    eigen_ = u.hoch + u.runter;
  return [
    kopf,
    `<section>${wahl(
      'wj',
      'Jahr',
      j,
      Y.map((y) => [y, y]),
    )}<div class="kz" style="margin:12px 0"><div>${j - 1}, ${bnWort()}<b>${eur(a, 0)}</b></div><div class="hell">${j}, ${bnWort()}<b>${eur(b, 0)}</b></div></div>${R.map(reihe).join('')}<p class="mu" style="margin-top:8px">Tippe auf eine Zeile, um die Aktien dahinter zu sehen.${S.netto ? ' Die ersten vier Zeilen sind brutto, der Unterschied bei den Steuern steht darunter.' : ''}</p></section>`,
    `<section class="abgesetzt"><h2>Aus eigener Kraft</h2><p class="les">Erhöhungen minus Kürzungen, gemessen an den Dividenden des Vorjahres, brutto.</p><div class="kraft">${kraft.map((q) => `<div${q.y === j ? ' class="an"' : ''}><b>${VZ(q.v)}</b><span style="height:${ko * px}px"><i style="height:${Math.max(0, q.v) * px}px;background:var(--gut)"></i></span><span class="u" style="height:${ku * px}px"><i style="height:${Math.max(0, -q.v) * px}px;background:var(--ann)"></i></span>${q.y}</div>`).join('')}</div><p style="margin-top:14px">Ohne Käufe, Verkäufe und Wechselkurse wären deine Dividenden ${j} ${Math.abs(eigen_) < kleinst() ? 'gleich geblieben' : `um <b>${eur(Math.abs(eigen_), 0)}</b> ${eigen_ < 0 ? 'gesunken' : 'gestiegen'}`}, vor Steuern.</p></section>`,
  ];
}

// ---- Monatsgeld: Dividenden der letzten zwölf Monate, geteilt durch zwölf ----
const letzteZwoelf = (A, tag) => sum(A.filter((z) => z.pay > vorEinemJahr(tag) && z.pay <= tag)) / 12;
// Punkte [Tag, Betrag]: jedes Monatsende ab einem Jahr nach dem ersten Kauf, dazu heute
function geldVerlauf(A) {
  const erster = ersterKauf(ids());
  if (!erster) return [];
  const ab = einJahrSpaeter(erster),
    r = [];
  for (let y = +ab.slice(0, 4); y <= J1; y++)
    for (let m = 1; m <= 12; m++) {
      const ende = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      if (ende >= ab && ende !== heute) r.push([ende, letzteZwoelf(A, ende)]);
    }
  if (heute >= ab) r.push([heute, letzteZwoelf(A, heute)]);
  return r.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
// Abstand der Linien, rund und so groß, dass höchstens fünf bis zum Betrag passen
const geldStufe = (v) => {
  const zehner = 10 ** Math.floor(Math.log10(Math.max(v, 1) / 5));
  return Math.max(
    0.5,
    [1, 2.5, 5, 10].map((s) => s * zehner).find((s) => v / s <= 5),
  );
};
const monatWort = (tag) => `${M[tag.slice(5, 7) - 1]} ${tag.slice(0, 4)}`;
function dashGeld(A) {
  const P = geldVerlauf(A),
    da = P.filter(([t]) => t <= heute),
    jetzt = letzteZwoelf(A, heute),
    kopf = `${dashKopf('Dein Monatsgeld', `${bnWort()} im Monat, Durchschnitt der letzten zwölf Monate`)}<div class="gross" style="margin-top:6px">${eur(jetzt, 0)}</div>`;
  if (da.length < 2 || !(jetzt > 0))
    return [
      kopf,
      '<section><p class="mu">Die Linie erscheint, wenn dein erster Kauf mehr als ein Jahr her ist.</p></section>',
    ];
  const mx = Math.max(...P.map((p) => p[1])) * 1.06,
    // liegt die Schätzung weit über heute, richtet sich der Abstand nach ihr
    stufe = geldStufe(mx > 20 * geldStufe(jetzt) ? mx : jetzt),
    t0 = TAG(P[0][0]),
    t1 = TAG(P.at(-1)[0]),
    B = bildBreite(),
    // Höhe der Grundlinie
    U = LAGE.breit ? Math.min(400, Math.max(260, LAGE.hoch - 470)) : 220,
    X = (t) => +(((TAG(t) - t0) / (t1 - t0 || 1)) * B).toFixed(1),
    Yk = (v) => +(U - (v / mx) * (U - 15)).toFixed(1),
    linie = (l) => l.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t)} ${Yk(v)}`).join(''),
    kommt = P.filter(([t]) => t >= heute),
    marken = [];
  for (let s = stufe; s <= mx; s += stufe) marken.push(s);
  const erreicht = marken.map((s) => [s, da.find((p) => p[1] >= s)?.[0]]).filter((q) => q[1]);
  const jahre_ = JAHRE().filter((y) => `${y}-07-01` >= P[0][0]),
    schritt = Math.ceil(jahre_.length / (LAGE.breit ? 12 : 6));
  const bild = [
    ...marken.map(
      (s) => `<path d="M0 ${Yk(s)}H${B}" stroke="var(--ln)"/><text x="0" y="${Yk(s) - 5}">${eur(s, 0)}</text>`,
    ),
    `<path d="${linie(da)}L${X(heute)} ${U}L0 ${U}Z" fill="var(--akz)" fill-opacity=".16"/>`,
    `<path d="${linie(da)}" fill="none" stroke="var(--akz)" stroke-width="3" stroke-linejoin="round"/>`,
    `<path d="${linie(kommt)}" fill="none" stroke="var(--akz)" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 6"/>`,
    `<path d="M0 ${U}H${B}" stroke="var(--rand)" stroke-width="1.5"/>`,
    ...erreicht
      .slice(-3)
      .map(
        ([, t]) =>
          `<circle cx="${X(t)}" cy="${Yk(letzteZwoelf(A, t))}" r="6" fill="var(--akz)" stroke="var(--bg)" stroke-width="2.5"/>`,
      ),
    ...jahre_
      .filter((y, i) => (jahre_.length - 1 - i) % schritt === 0)
      .map(
        (y) =>
          `<text x="${Math.min(B - 16, Math.max(16, X(`${y}-07-01`)))}" y="${U + 20}" text-anchor="middle">${y}</text>`,
      ),
  ];
  // Ziele zur Auswahl: die nächsten runden Beträge und das selbst eingetragene
  const halb = stufe / 2,
    naechstes = Math.ceil((jetzt * 1.05) / halb) * halb,
    ziel = meinZiel() || naechstes,
    auswahl = [...new Set([naechstes, naechstes + halb, naechstes + 3 * halb, ziel])].sort((a, b) => a - b),
    wann = kommt.find((p) => p[1] >= ziel)?.[0],
    fertig = jetzt >= ziel,
    ende = P.at(-1);
  return [
    kopf,
    `<section><svg class="ku" viewBox="0 0 ${B} ${U + 26}" role="img" aria-label="Dividenden pro Monat, ${bnWort()}: von ${eur(P[0][1], 0)} im ${monatWort(P[0][0])} auf ${eur(jetzt, 0)} heute, geschätzt ${eur(ende[1], 0)} im ${monatWort(ende[0])}">${bild.join('')}</svg><p class="mu" style="margin-top:8px">Gepunktet: geschätzt, mit deinen heutigen Stückzahlen.</p>${
      erreicht.length
        ? `<div class="drei meilen">${erreicht
            .slice(-3)
            .map(([s, t]) => `<div><b>${eur(s, 0)}</b><br>${M[t.slice(5, 7) - 1].slice(0, 3)} ${t.slice(0, 4)}</div>`)
            .join(
              '',
            )}</div><p class="mu" style="margin-top:8px">Wann der Schnitt den Betrag zum ersten Mal erreicht hat.</p>`
        : ''
    }</section>`,
    `<section class="abgesetzt"><h2>Mein Ziel</h2>${wahl(
      'ziel',
      'Ziel im Monat',
      ziel,
      auswahl.map((z) => [z, anzahl(z)]),
      'margin:10px 0 14px;background:var(--bg)',
    )}<div class="fort"><i style="width:${Math.min(100, (jetzt / ziel) * 100)}%"></i></div><div class="fl" style="margin:10px 0"><b>${fertig ? 'Erreicht' : `${Math.floor((jetzt / ziel) * 100)}\u00a0% erreicht`}</b><span>${fertig ? `${eur(jetzt - ziel, 0)} darüber` : `noch ${eur(ziel - jetzt, 0)} im Monat`}</span></div><p class="mu">${
      fertig
        ? ''
        : wann
          ? `Ohne weitere Käufe erreichst du das Ziel nach den Schätzungen im ${monatWort(wann)}.`
          : `Ohne weitere Käufe sind es nach den Schätzungen Ende ${J1} ${eur(ende[1], 0)}. Dann fehlen noch ${eur(ziel - ende[1], 0)}.`
    }</p><button class="b" data-a="zneu" style="margin-top:12px;background:var(--bg)">Eigenes Ziel eintragen</button></section>`,
  ];
}
function zielFenster() {
  $('#d').innerHTML =
    `<form id="zf"><h1 style="font-size:26px">Mein Ziel</h1><label class="f">Dividenden im Monat, €<input id="zb" inputmode="decimal" value="${meinZiel() ? feldzahl(meinZiel()) : ''}"></label><p id="zm" role="alert" style="font-weight:600"></p><button class="b v" style="height:52px">Übernehmen</button><button type="button" class="b" data-a="zu">Abbrechen</button></form>`;
  $('#d').showModal();
}
function zielSpeichern(e) {
  e.preventDefault();
  const v = zahl($('#zb').value);
  if (!(v > 0)) return ($('#zm').textContent = 'Bitte einen Betrag über 0 eintragen.');
  setzeZiel(v);
  $('#d').close();
  zeig();
}
// Mit je einer Aktie gilt ein eigenes Ziel, das nicht gespeichert wird. Das echte bleibt verborgen und unverändert.
const meinZiel = () => (E.eins ? S.ziel : E.ziel) || 0;
const setzeZiel = (v) => {
  (E.eins ? S : E).ziel = v;
  if (bereit) merke();
};

// ---- Matrix: jeder Monat ein Feld ----
// Ein Monat „2026-05“: Summe, Vergleich mit dem Vorjahr und je Firma ein Balken, die größte zuerst
function monatFirmen(A, monat) {
  const [y, m] = monat.split('-').map(Number),
    l = imMonat(imJahr(A, y), m),
    v = sum(l),
    vor = sum(imMonat(imJahr(A, y - 1), m)),
    je = {};
  for (const z of l) (je[z.id] ??= []).push(z);
  return {
    titel: `${M[m - 1]} ${y}`,
    v,
    vergleich: vor > 0 && v > 0 ? `${VE(v - vor)} gegenüber ${M[m - 1]} ${y - 1}` : '',
    inhalt: balken(
      Object.entries(je)
        .map(([id, Z]) => ({ id, n: holeWert(id).n, v: sum(Z), Z, ziel: zuWert(id) }))
        .sort((a, b) => b.v - a.v)
        .map((q) => ({
          ...q,
          z: [
            `${PZ(q.v / (v || 1), 0)} davon`,
            ...q.Z.map((z) => `${dat(z.pay)}, ${WORT[z.st]}, ${malText(z)}${S.netto ? ' brutto' : ''}`),
          ].join('<br>'),
        })),
    ),
  };
}
// Auf dem Handy steht ein angetippter Monat im Fenster, auf breiten Geräten neben der Matrix
FENSTER.mt = (x, { A }) => {
  const q = monatFirmen(A, x);
  return {
    titel: q.titel,
    wert: eur(q.v),
    unter: [bnWort(), q.vergleich].filter(Boolean).join(', '),
    inhalt: q.inhalt,
  };
};
function dashMatrix(A) {
  const Y = JAHRE()
      .filter((y) => y <= DIESES + 1 && sum(imJahr(A, y)) > 0)
      .slice(-7),
    kopf = (t) => dashKopf('Alle Monate auf einen Blick', t);
  if (!Y.length) return [kopf('Noch keine Dividenden.')];
  const feld = Y.map((y) => {
      const l = imJahr(A, y);
      return M.map((m, i) => imMonat(l, i + 1));
    }),
    mx = Math.max(1, ...feld.flat().map((l) => sum(l))),
    tausend = mx >= 2000,
    kurz = (v) => (v > 0 ? (tausend ? de(v / 1000, 1) : de(v, stellen(v))) : '–'),
    vorgabe = `${Y.includes(DIESES) ? DIESES : Y.at(-1)}-${heute.slice(5, 7)}`,
    an = Y.includes(+S.mx?.slice(0, 4)) ? S.mx : vorgabe,
    q = monatFirmen(A, an);
  const zelle = (l, y, i) => {
    const w = sum(l),
      tag = `${y}-${String(i + 1).padStart(2, '0')}`,
      // Wurzel, damit auch kleine Monate unterscheidbar bleiben
      ton = w > 0 ? Math.min(5, 1 + Math.floor(Math.sqrt(w / mx) * 5)) : 0;
    return `<button class="t${ton}" data-a="mx" data-v="${tag}" aria-pressed="${tag === an}" aria-label="${M[i]} ${y}: ${eur(w, 0)}">${kurz(w)}</button>`;
  };
  return [
    kopf(
      `Dividenden ${bnWort()}${tausend ? ' in Tausend Euro' : ' in Euro'}. Tippe auf einen Monat und du siehst, welche Firma wie viel zahlt.`,
    ),
    `<section><div class="matrix" style="grid-template-columns:32px repeat(${Y.length},minmax(0,1fr))"><span></span>${Y.map((y) => `<span class="k">${y}</span>`).join('')}${M.map((m, i) => `<span>${m.slice(0, 3)}</span>${Y.map((y, n) => zelle(feld[n][i], y, i)).join('')}`).join('')}<b>Jahr</b>${feld.map((f) => `<b class="k">${kurz(sum(f.flat()))}</b>`).join('')}</div>${Y.at(-1) > DIESES ? `<p class="mu" style="margin-top:8px">${Y.at(-1)} ist eine Prognose mit deinen heutigen Stückzahlen.</p>` : ''}</section>`,
    ...(LAGE.breit
      ? [
          `<section><div class="fl"><h2 style="margin:0">${q.titel}</h2><b style="font-size:22px">${eur(q.v, 0)}</b></div>${q.vergleich ? `<p class="mu" style="margin-bottom:8px">${q.vergleich}</p>` : ''}${q.inhalt}</section>`,
        ]
      : []),
  ];
}

// ---- Ernstfall: gedachte Kürzungen ----
// Dividenden eines Jahres, wenn die gewählten Aktien um einen Anteil kürzen. Steuern werden neu gerechnet, weil der Pauschbetrag dann anders aufgeht.
const gekuerzt = (L, wer, teil) =>
  versteuern(L.map((z) => ({ ...z, brutto: z.brutto * (wer.includes(z.id) ? 1 - teil : 1) })));
// Vorauswahl: die Branche, aus der am meisten Dividende kommt
function groessteBranche(P) {
  const g = {};
  for (const p of P) (g[gruppe(holeWert(p.id), 'b')] ??= []).push(p);
  return (Object.values(g).sort((a, b) => sum(b) - sum(a))[0] || []).map((p) => p.id);
}
function dashErnst(A) {
  const nj = naechstesJahr(),
    L = imJahr(A, nj),
    P = ids()
      .map((id) => ({ id, v: sum(L.filter((z) => z.id === id)) }))
      .filter((p) => p.v > 0)
      .sort((a, b) => b.v - a.v),
    wer = (S.ef || groessteBranche(P)).filter((id) => P.some((p) => p.id === id)),
    q = [25, 50, 100].includes(+S.eq) ? +S.eq : 50,
    g = sum(L),
    rest = sum(gekuerzt(L, wer, q / 100)),
    weg = g - rest,
    mx = P[0]?.v || 1;
  const kopf = dashKopf('Was, wenn jemand kürzt?', 'Tippe Aktien an und wähle, wie stark sie kürzen.');
  if (!P.length) return [kopf];
  return [
    kopf,
    `<section><div class="abgesetzt"><div class="fl"><b style="font-size:32px;line-height:1.1">${eur(rest, 0)}</b>${weg > kleinst() ? `<b class="minus" style="font-size:18px">${VZ(-weg / g, 0)}</b>` : ''}</div><div class="fort zwei" style="margin:12px 0"><i style="width:${(rest / g) * 100}%"></i></div><p class="mu">${weg > kleinst() ? `statt ${eur(g, 0)} ${bnWort()} im Jahr ${nj}. Es fehlen ${eur(weg, 0)}, im Monat ${eur(weg / 12, 0)}.` : `${bnWort()} im Jahr ${nj}, wenn niemand kürzt.`}</p></div>${wahl(
      'eq',
      'Kürzung',
      q,
      [
        [25, 'um 25\u00a0%'],
        [50, 'um 50\u00a0%'],
        [100, 'streichen'],
      ],
      'margin:12px 0 0',
    )}</section>`,
    `<section class="ernst">${P.map((p) => {
      const an = wer.includes(p.id),
        w = (p.v / mx) * 100,
        k = an ? (w * q) / 100 : 0;
      return `<button data-a="ef" data-v="${esc(p.id)}" aria-pressed="${an}"><span>${pkt(p.id)}${esc(holeWert(p.id).n)}</span><div><i style="width:${w - k}%"></i><i class="w" style="width:${k}%"></i></div><b>${eur(p.v, 0)}</b></button>`;
    }).join('')}${wer.length ? '<button class="b" data-a="efweg">Auswahl aufheben</button>' : ''}</section>`,
  ];
}

// ---- Treppen: Dividende je Aktie, Jahr für Jahr ----
// Jahre mit vollständigen Angaben in der Währung der Firma, ab dem ersten Jahr mit einer Zahlung
function treppe(id) {
  const Y = JAHRE().filter((y) => y <= DIESES && jahrKomplett(id, y)),
    l = Y.slice(-7).map((y) => ({ y, v: imJahr(termine(id), y).reduce((a, t) => a + (t.p ?? t.dps), 0) })),
    von = l.findIndex((q) => q.v > 0);
  return von < 0 ? [] : l.slice(von);
}
function dashTreppe() {
  const T = aktiv()
      .map((id) => ({ id, l: treppe(id) }))
      .filter((q) => q.l.length > 1)
      .map((q) => ({ ...q, p: q.l.at(-1).v / q.l[0].v - 1 }))
      .sort((a, b) => b.p - a.p),
    ohne = aktiv()
      .filter((id) => !T.some((q) => q.id === id))
      .map((id) => holeWert(id).n),
    farbeVon = (l, i) => {
      const d = i ? l[i].v / (l[i - 1].v || 1e-9) - 1 : 0;
      return Math.abs(d) < 0.0005 ? 'var(--grau)' : d > 0 ? 'var(--gut)' : 'var(--ann)';
    };
  const karte = ({ id, l, p }) => {
    const mx = Math.max(...l.map((q) => q.v)),
      leer_ = Array(7 - l.length).fill('<i style="height:2px;background:var(--ln)"></i>');
    return `<button data-a="wert" data-v="${esc(id)}"><b>${esc(holeWert(id).n)}</b><div aria-hidden="true">${[...leer_, ...l.map((q, i) => `<i style="height:${Math.max(2, (q.v / mx) * 56)}px;background:${farbeVon(l, i)}"></i>`)].join('')}</div><span><strong>${Math.abs(p) < 0.0005 ? '0\u00a0%' : VZ(p, 0)}</strong> seit ${l[0].y}</span></button>`;
  };
  return [
    dashKopf(
      'Wer zahlt verlässlich mehr?',
      `Dividende je Aktie und Jahr in der Währung der Firma. Jeder Balken ist ein Jahr, der letzte ist ${DIESES}.`,
      '',
    ),
    `<section class="ganz"><div class="leg" style="margin:0 0 12px"><span><i style="background:var(--gut)"></i>erhöht</span><span><i style="background:var(--grau)"></i>gleich oder Start</span><span><i style="background:var(--ann)"></i>gekürzt</span></div><div class="treppen">${T.map(karte).join('')}</div>${ohne.length ? `<p class="mu" style="margin-top:12px">Nicht dabei: ${ohne.map(esc).join(', ')}. Dort gibt es noch keine zwei Jahre mit Dividende.</p>` : ''}</section>`,
  ];
}

// ---- Landkarte: Dividendenrendite gegen Ausschüttungsquote ----
const kurzName = (n) => (n.length > 16 ? n.split(' ').slice(0, 2).join(' ').slice(0, 18) : n);
// Sucht für jeden Kreis {x,y,r,n} einen Platz für den Namen, an dem er möglichst nichts verdeckt. Große Kreise kommen zuerst.
// auf: der Name liegt trotzdem auf einem Kreis und braucht einen Rand, damit er lesbar bleibt.
function namenSetzen(l, B, H, belegt = []) {
  const flaeche = [...belegt],
    kreise = l.map((q) => [q.x - q.r, q.y - q.r, q.x + q.r, q.y + q.r]),
    deckt = (a, b) =>
      Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
      Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return l.map((q) => {
    const w = q.n.length * 6.6 + 2,
      orte = [];
    for (const dy of [0, -12, 12, -24, 24])
      orte.push([q.x + q.r + 5, q.y + dy, 'start'], [q.x - q.r - 5, q.y + dy, 'end']);
    orte.push([q.x, q.y - q.r - 11, 'middle'], [q.x, q.y + q.r + 11, 'middle']);
    let best = null;
    orte.forEach(([x, y, a], i) => {
      const x0 = a === 'start' ? x : a === 'end' ? x - w : x - w / 2,
        k = [x0, y - 8, x0 + w, y + 8],
        raus = Math.max(0, -k[0]) + Math.max(0, k[2] - B) + Math.max(0, -k[1]) + Math.max(0, k[3] - H),
        note = raus * 50 + [...flaeche, ...kreise].reduce((s, f) => s + deckt(k, f), 0) + i * 0.5;
      if (!best || note < best.note) best = { note, k, tx: x, ty: y + 5, a };
    });
    flaeche.push(best.k);
    return { ...q, ...best, auf: kreise.some((f) => deckt(best.k, f) > 0) };
  });
}
// Ausschüttungsquote eines Jahres: Dividende je Aktie geteilt durch den Gewinn je Aktie. Infinity heißt Verlust, null heißt unbekannt.
function quote(id, j) {
  const w = holeWert(id),
    T = imJahr(termine(id), j),
    g = w.gj?.[j];
  if (!T.length || !jahrKomplett(id, j)) return null;
  const euro = sum(T, 'dps');
  if (g) {
    if (!(g.v > 0)) return { q: Infinity, g };
    const gleich = T.every((t) => t.u === g.u && t.p > 0);
    return { q: gleich ? sum(T, 'p') / g.v : euro / (g.v * inEuro(`${j}-12-31`, g.u)), g };
  }
  // Der Jahresbericht kommt erst im Frühjahr. Bis dahin zählt der erwartete Gewinn, auch noch für das gerade beendete Jahr.
  return +j >= DIESES - 1 && w.gw ? { q: euro / w.gw, g: null } : null;
}
// Punkt einer Aktie auf der Landkarte: Dividendenrendite wie im Reiter Depot (nur Dividenden, die du bekommen hast), Quote und deine Dividende, brutto
function kartenPunkt(id, j, A) {
  const nach = +j > DIESES,
    p = nach ? pos(id) : posEnde(id, j),
    div = nach
      ? p.s * dpsJahr(id, j)
      : sum(
          imJahr(A, j).filter((z) => z.id === id),
          'brutto',
        ),
    wert = nach ? p.v : p.vz,
    q = quote(id, j);
  return { id, j: +j, w: p.w, s: p.s, div, ren: wert > 0 ? div / wert : 0, aus: q?.q ?? null, g: q?.g, da: p.s > 0 };
}
const quoteWort = (q) => (q === Infinity ? 'Verlust' : PZ(q, 0));
// Quote einer Aktie Jahr für Jahr als Säulen, darunter die Dividendenrendite. Über 200 % endet die Säule am oberen Rand.
function quotenSaeulen(l) {
  const mx = Math.min(2, Math.max(1.1, ...l.map((p) => p.aus))),
    hoch = (q) => (Math.min(q, mx) / mx) * 120;
  return `<div class="quoten" style="min-height:140px">${l
    .map(
      (p) =>
        `<div><b>${quoteWort(p.aus)}</b><i${p.j > DIESES ? ' class="ges"' : ''} style="height:${hoch(p.aus).toFixed(1)}px;background-color:var(${p.aus > 1 ? '--ann' : '--akz'})"></i></div>`,
    )
    .join(
      '',
    )}<u style="bottom:${hoch(1).toFixed(1)}px"></u></div><div class="quoten unten">${l.map((p) => `<div><b>${p.j}</b>${PZ(p.ren)}</div>`).join('')}</div>`;
}
function dashKarte(A) {
  const nj = naechstesJahr(),
    Y = JAHRE().filter((y) => y <= nj),
    alle_ = Y.map((y) => ids().map((id) => kartenPunkt(id, y, A))),
    gut = (p) => p.da && p.ren > 0 && p.aus != null,
    mit = Y.filter((y, i) => alle_[i].some(gut)),
    j = mit.includes(+S.kj) ? +S.kj : mit.at(-1),
    kopf = dashKopf(
      'Hohe Rendite, wie gut gedeckt?',
      'Nach rechts mehr Dividendenrendite, nach oben mehr vom Gewinn ausgeschüttet. Je größer der Kreis, desto mehr zahlt dir die Aktie.',
      '',
    );
  if (!mit.length) return [kopf, '<section><p class="mu">Dafür fehlen noch Gewinne.</p></section>'];
  const L = alle_[Y.indexOf(j)],
    P = L.filter(gut).sort((a, b) => b.div - a.div),
    ohne = L.filter((p) => p.da && !gut(p)).map((p) => p.w.n),
    // Die Achsen gelten für alle Jahre, damit sich beim Wechseln nur die Kreise bewegen. Ausreißer stehen am Rand und zeigen ihre Zahl.
    jede = alle_.flat().filter(gut),
    x0 = Math.max(0, Math.floor(Math.min(...jede.map((p) => p.ren * 100)) - 0.3)),
    x1 = Math.max(x0 + 2, Math.min(14, Math.ceil(Math.max(...jede.map((p) => p.ren * 100)) + 0.3))),
    y1 = Math.min(1.8, Math.max(1.2, Math.max(...jede.map((p) => p.aus)) + 0.08)),
    B = bildBreite(),
    U = LAGE.breit ? Math.min(540, Math.max(400, LAGE.hoch - 330)) : 440,
    Xk = (v) => 34 + ((Math.min(v, x1 - 0.4) - x0) / (x1 - x0)) * (B - 34),
    Yk = (v) => U - (Math.min(v, y1 - 0.09) / y1) * (U - 4),
    hundert = Yk(1),
    name = (p) =>
      [kurzName(p.w.n), p.aus > y1 - 0.09 && quoteWort(p.aus), p.ren * 100 > x1 - 0.4 && `${PZ(p.ren)} Rendite`]
        .filter(Boolean)
        .join(', '),
    K_ = namenSetzen(
      P.map((p) => ({
        id: p.id,
        n: name(p),
        x: Xk(p.ren * 100),
        y: Yk(p.aus),
        r: Math.max(5, Math.sqrt(p.div / P[0].div) * (LAGE.breit ? 28 : 20)),
      })),
      B,
      U,
      [[34, 4, 245, 26]],
    ),
    // die gewählte Aktie bleibt beim Wechsel des Jahres gewählt, auch wenn sie in diesem Jahr fehlt
    wid = jede.some((p) => p.id === S.lk) ? S.lk : [...P].sort((a, b) => b.aus - a.aus)[0].id,
    w = holeWert(wid),
    jetzt = L.find((p) => p.id === wid),
    weg = jede.filter((p) => p.id === wid),
    schritt = Math.ceil((x1 - x0) / (LAGE.breit ? Math.floor((B - 34) / 46) : 7)),
    marken = Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i).filter((v) => v < x1 && (v - x0) % schritt === 0),
    erwartet = P.some((p) => !p.g);
  const bild = [
    `<rect x="34" y="4" width="${B - 34}" height="${hundert - 4}" rx="8" fill="var(--ann)" fill-opacity=".13"/><text x="42" y="21" style="fill:var(--ink)">zahlt mehr aus, als sie verdient</text>`,
    `<path d="M34 ${Yk(0.5)}H${B}M34 ${U}H${B}" stroke="var(--ln)"/><path d="M34 ${hundert}H${B}" stroke="var(--ann)" stroke-width="2"/>`,
    ...[
      [1, '100'],
      [0.5, '50'],
      [0, '0\u00a0%'],
    ].map(([v, t]) => `<text x="29" y="${Yk(v) + 4}" text-anchor="end">${t}</text>`),
    ...marken.map((v) => `<text x="${Xk(v)}" y="${U + 20}" text-anchor="middle">${v}\u00a0%</text>`),
    ...K_.map(
      (q) =>
        `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${q.r.toFixed(1)}" fill="${farbe(q.id)}" stroke="var(${q.id === wid ? '--ink' : '--bg'})" stroke-width="${q.id === wid ? 3 : 2}"/>`,
    ),
    ...K_.map(
      (q) =>
        `<text x="${q.tx.toFixed(1)}" y="${q.ty.toFixed(1)}" text-anchor="${q.a}" style="fill:var(--ink)${q.id === wid ? ';font-weight:700' : ''}${q.auf ? ';stroke:var(--bg);stroke-width:4px;stroke-linejoin:round;paint-order:stroke' : ''}">${esc(q.n)}</text>`,
    ),
    // größere, unsichtbare Tippflächen, kleine Kreise obenauf
    ...K_.map(
      (q) =>
        `<circle data-a="lk" data-v="${esc(q.id)}" cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${Math.max(16, q.r).toFixed(1)}" fill="transparent" style="cursor:pointer"/>`,
    ),
  ];
  const gewinnWort_ = w.art ? esc(w.art) : 'Gewinn',
    einheit = (g) => `${de(g.v)} ${g.u}`,
    zahlen = !(jetzt?.da && gut(jetzt))
      ? `<p class="mu">${jetzt?.da ? `Für ${j} fehlen Angaben.` : `Ende ${j} nicht im Depot.`}</p>`
      : zeile('Dividendenrendite', PZ(jetzt.ren)) +
        zeile('Ausschüttungsquote', quoteWort(jetzt.aus)) +
        zeile(
          `${gewinnWort_} je Aktie${jetzt.g ? '' : ', erwartet'}`,
          jetzt.g ? einheit(jetzt.g) : `${de(w.gw / (FX[w.u] || 1))} ${w.u}`,
        ) +
        zeile('Deine Dividende, brutto', eur(jetzt.div, 0));
  return [
    kopf,
    `<section>${wahl(
      'kj',
      'Jahr',
      j,
      mit.map((y) => [y, y]),
    )}<svg class="ku" style="margin-top:14px" viewBox="0 0 ${B} ${U + 26}" role="img" aria-label="Dividendenrendite und Ausschüttungsquote ${j}: ${P.map((p) => `${esc(p.w.n)} ${PZ(p.ren)} und ${quoteWort(p.aus)}`).join(', ')}">${bild.join('')}</svg><p class="mu" style="margin-top:8px">${j < DIESES ? `Aktien, die du Ende ${j} hattest, mit den Kursen von damals.` : j > DIESES ? `Prognose mit deinen heutigen Aktien und Kursen.` : 'Deine heutigen Aktien und Kurse.'}${erwartet ? ' Gerechnet mit dem erwarteten Gewinn, wo der Jahresbericht noch fehlt.' : ''}${ohne.length ? ` Nicht dabei: ${ohne.map(esc).join(', ')}. Dort kam keine Dividende, oder es fehlen Angaben für ${j}.` : ''}</p></section>`,
    `<section class="abgesetzt"><h2>${pkt(wid)}${esc(w.n)} ${j}</h2>${zahlen}<p class="mu" style="margin-top:8px">Tippe auf einen Kreis, um die Aktie zu wechseln.</p>${
      weg.length > 1
        ? `<h3>Ausschüttungsquote je Jahr</h3>${quotenSaeulen(weg)}<p class="mu" style="margin-top:8px">Die Linie steht bei 100\u00a0%. Unter dem Jahr steht die Dividendenrendite.</p>`
        : ''
    }${w.gjText ? `<p class="mu" style="margin-top:12px">${esc(w.gjText)}</p>` : ''}</section>`,
  ];
}

const DASHBOARD = {
  wuchs: dashWuchs,
  geld: dashGeld,
  matrix: dashMatrix,
  ernst: dashErnst,
  treppe: dashTreppe,
  karte: dashKarte,
};
// Die Ursache „Käufe und Verkäufe“, getrennt nach dem Jahr, in dem gekauft oder verkauft wurde
function handelTeil(U, j) {
  const g = {};
  for (const { k, v } of U.flatMap((u) => u.handel)) {
    const q = (g[(k.art === 'v' ? 'v' : 'k') + k.d.slice(0, 4)] ??= {});
    (q[k.w] ??= []).push({ k, v });
  }
  const text = (art, y) =>
      art === 'k'
        ? y < j
          ? `${j - 1} kam dafür erst ein Teil der Dividenden, ${j} zahlen sie das ganze Jahr.`
          : `Zählen ab dem ersten Ex-Tag nach dem Kauf. Was ${j} noch fehlt, kommt ${j + 1} dazu.`
        : y < j
          ? `${j - 1} kam davon noch ein Teil der Dividenden, ${j} nichts mehr.`
          : `Seit dem Verkauf kommen davon keine Dividenden mehr.`,
    // Stückzahl und Monate der Käufe oder Verkäufe, jeder zählt einmal, auch wenn er mehrere Zahlungen verändert hat
    wann = (l) => {
      const k = inReihe([...new Set(l.map((q) => q.k))]);
      return `${stk({ s: sum(k, 's') })}, ${[...new Set(k.map((q) => M[q.d.slice(5, 7) - 1].slice(0, 3)))].join(', ')}`;
    },
    T = Object.entries(g)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([wo, q]) => {
        const [art, y] = [wo[0], +wo.slice(1)],
          l = Object.entries(q)
            .map(([id, h]) => ({ id, n: holeWert(id).n, v: sum(h), z: wann(h), ziel: zuWert(id) }))
            .filter((q) => Math.abs(q.v) >= kleinst())
            .sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
        return { n: `${art === 'k' ? 'Käufe' : 'Verkäufe'} ${y}`, text: text(art, y), v: sum(l), l };
      })
      .filter((q) => q.l.length),
    mx = Math.max(0, ...T.flatMap((q) => q.l.map((p) => Math.abs(p.v))));
  if (!T.length) return `<p class="mu">Käufe und Verkäufe haben ${j} nichts verändert.</p>`;
  return `<div class="kz">${T.map((q) => `<div>${q.n}<b>${VE(q.v)}</b></div>`).join('')}</div>${T.map(
    (q) => `<div>${zwischen(q.n)}<p class="mu">${q.text}</p>${balken(q.l, (v) => VE(v), mx)}</div>`,
  ).join('')}`;
}
// Welche Aktien hinter einer Ursache des Wachstums stehen
FENSTER.wu = (x, { A }) => {
  const j = wuchsJahr(wuchsJahre(A)),
    U = ursachen(j),
    l = U.map((u) => ({ id: u.id, n: holeWert(u.id).n, v: u[x], ziel: zuWert(u.id) }))
      .filter((q) => Math.abs(q.v) >= kleinst())
      .sort((a, b) => Math.abs(b.v) - Math.abs(a.v)),
    s = sum(U, x);
  return {
    titel: URSACHEN.find(([k]) => k === x)[1],
    wert: VE(s) || eur(0, 0),
    unter: `Veränderung der Dividenden ${j} gegenüber ${j - 1}, brutto`,
    inhalt:
      x === 'kauf'
        ? handelTeil(U, j)
        : `${
            {
              hoch: '<p class="mu">Höhere und zusätzliche Zahlungen je Aktie, über das ganze Jahr und nur für Stücke, die du schon ein Jahr vorher hattest.</p>',
              runter:
                '<p class="mu">Niedrigere und ausgefallene Zahlungen je Aktie, nur für Stücke, die du schon ein Jahr vorher hattest.</p>',
              kurs: '<p class="mu">Dieselbe Dividende war durch Dollar und Pfund in Euro mehr oder weniger wert.</p>',
            }[x]
          }${balken(l, (v) => VE(v))}`,
  };
};
