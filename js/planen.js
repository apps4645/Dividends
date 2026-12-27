'use strict';
// Umschichten ausprobieren: gedachte Verkäufe, Käufe und neues Geld. Liegt nur auf dem Gerät und berührt weder K noch Airtable.

// l enthält Schritte in der Form einer Transaktion, aber ohne Kurs. Der kommt beim Rechnen frisch dazu.
// Käufe mit p bekommen so viel Prozent vom Geld, ihre Stückzahl s rechnet planAufteilen jedes Mal neu aus.
let PLAN = { geld: 0, l: [] };
const NEUER = '+';
// Rechnet f mit anderen Transaktionen und stellt die echten danach in jedem Fall wieder her
const mitK = (neu, f) => {
  const echt = K;
  K = neu;
  try {
    return f();
  } finally {
    K = echt;
  }
};
const planName = (x) => x.name || holeWert(x.w)?.n || 'Unbekannt';
const planKurs = (x) => (x.name ? x.kurs : holeWert(x.w)?.kurs) || 0;
const alsTrade = (x) => ({ ...x, k: planKurs(x), g: 0, d: heute });
// Schritte, die mit dem echten Bestand aufgehen. Hat sich das Depot geändert, kann ein alter Verkauf zu groß sein.
function planSchritte(l) {
  const gut = [],
    schlecht = [],
    // Käufe nach Prozent, bei denen das Geld nicht für ein Stück reicht
    leer = [];
  for (const x of [...l].sort((a, b) => (a.art === 'v' ? 1 : 0) - (b.art === 'v' ? 1 : 0))) {
    if (x.p > 0 && !(x.s > 0)) {
      leer.push(x);
      continue;
    }
    const passt = planKurs(x) > 0 && !(x.art === 'v' && zuVielVerkauft([...K, ...gut, alsTrade(x)], x.w));
    (passt ? gut : schlecht).push(passt ? alsTrade(x) : x);
  }
  return { gut, schlecht, leer };
}
const planBetrag = (l, art) => l.filter((x) => x.art === art).reduce((a, x) => a + x.s * x.k, 0);
const planSteuern = (l) => mitK(l, () => sum(verkaufSteuern(alle()), 'steuer'));
const planProzent = (l) => l.reduce((a, x) => a + (x.p > 0 ? x.p : 0), 0);
// 33,3 dreimal gilt als alles
const ALLES = 99.85;
// Verteilt geld auf die Käufe mit Prozenten, nur ganze Stücke. Unter 100 % wird abgerundet.
// Bei 100 % bleibt fast nichts liegen: die teuerste Aktie zuerst gerundet, die günstigste nimmt am Ende auf, was übrig ist.
function planVerteilen(l, geld) {
  const ganz = planProzent(l);
  let frei = Math.max(0, geld),
    offen = ganz;
  if (ganz < ALLES || l.some((x) => !(planKurs(x) > 0)))
    return l.map((x) => {
      const k = planKurs(x);
      return { ...x, s: k > 0 ? Math.floor((frei * x.p) / Math.max(100, ganz) / k + 1e-9) : 0 };
    });
  return [...l]
    .sort((a, b) => planKurs(b) - planKurs(a))
    .map((x, i) => {
      const k = planKurs(x),
        hoechstens = Math.floor(frei / k + 1e-9),
        s = i === l.length - 1 ? hoechstens : Math.min(hoechstens, Math.round((frei * x.p) / offen / k));
      frei -= s * k;
      offen -= x.p;
      return { ...x, s };
    });
}
// Rechnet Prozente in Stück um. Sie gelten für das ganze Geld: neues Geld und Erlöse nach Steuern.
// Gibt die Schritte, dieses Geld und die Summe der Prozente zurück.
function planAufteilen(plan) {
  const teil = plan.l.filter((x) => x.art === 'k' && x.p > 0);
  if (!teil.length) return { l: plan.l, geld: 0, proz: 0 };
  const { gut } = planSchritte(plan.l.filter((x) => !teil.includes(x))),
    erloes = planBetrag(gut, 'v'),
    vorher = erloes ? planSteuern(K) : 0;
  let steuer = erloes ? planSteuern([...K, ...gut]) - vorher : 0,
    neu;
  // Dividenden der neuen Aktien können Pauschbetrag verbrauchen und die Steuer erhöhen, dann noch einmal mit weniger Geld
  for (let i = 0; i < 4; i++) {
    neu = planVerteilen(teil, plan.geld + erloes - steuer);
    if (!erloes) break;
    const st = planSteuern([...K, ...gut, ...neu.filter((x) => x.s > 0).map(alsTrade)]) - vorher;
    if (st <= steuer + 0.005) break;
    steuer = st;
  }
  const s = new Map(neu.map((x) => [x.id, x]));
  return { l: plan.l.map((x) => s.get(x.id) || x), geld: plan.geld + erloes - steuer, proz: planProzent(teil) };
}
// Bestand und Dividende eines vollen Jahres: Jede Position gilt als schon immer gehalten, damit vorher und nachher vergleichbar sind
function planBild(nj) {
  const P = aktiv().map((id) => ({ ...pos(id), id, n: holeWert(id).n })),
    voll = P.map((p) => {
      const k = K.find((x) => x.w === p.id && x.name);
      return { ...k, id: p.id, w: p.id, s: p.s, k: p.w.kurs, g: 0, d: '1900-01-01', art: 'k' };
    }),
    L = mitK(voll, () => imJahr(alle(), nj));
  for (const p of P) {
    const Z = L.filter((z) => z.id === p.id);
    p.brutto = sum(Z, 'brutto');
    p.netto = sum(Z, 'netto');
  }
  return { P, wert: sum(P, 'v'), brutto: sum(P, 'brutto'), netto: sum(P, 'netto') };
}
function planRechnung(plan = PLAN) {
  const nj = naechstesJahr(),
    teil = planAufteilen(plan),
    { gut, schlecht, leer } = planSchritte(teil.l),
    danach = [...K, ...gut],
    erloes = planBetrag(gut, 'v'),
    kaeufe = planBetrag(gut, 'k'),
    steuer = erloes ? planSteuern(danach) - planSteuern(K) : 0;
  return {
    nj,
    gut,
    schlecht,
    leer,
    // Summe der Prozente und das Geld, für das sie gelten
    proz: teil.proz,
    geld: teil.geld,
    erloes,
    kaeufe,
    steuer,
    rest: plan.geld + erloes - steuer - kaeufe,
    vor: planBild(nj),
    nach: mitK(danach, () => planBild(nj)),
  };
}

// Passt alle Käufe im gleichen Verhältnis an, damit Verkäufe nach Steuern und neues Geld sie genau bezahlen.
// Gibt den neuen Plan zurück, null wenn schon alles passt oder das Geld nicht für je ein Stück reicht.
function planAusgleich(R) {
  const geld = R.rest + R.kaeufe,
    kauf = R.gut.filter((x) => x.art === 'k');
  // nach Prozent verteilte Käufe passen schon von selbst
  if (!kauf.length || !(geld > 0) || R.proz) return null;
  // Ganze Stücke, mindestens eins. Die teuerste Aktie zuerst, die günstigste nimmt am Ende auf, was beim Runden übrig ist.
  const neu = new Map(),
    l = kauf.sort((a, b) => b.k - a.k);
  let frei = geld;
  for (const [i, x] of l.entries()) {
    const rest = l.slice(i),
      anteil = (frei * x.s * x.k) / rest.reduce((a, q) => a + q.s * q.k, 0),
      // so viel muss für je ein Stück der übrigen bleiben
      hoechstens = Math.floor((frei - rest.slice(1).reduce((a, q) => a + q.k, 0)) / x.k + 1e-9);
    if (hoechstens < 1) return null;
    const s = Math.min(hoechstens, Math.max(1, Math.round(anteil / x.k)));
    neu.set(x.id, i === l.length - 1 ? hoechstens : s);
    frei -= neu.get(x.id) * x.k;
  }
  if (kauf.every((x) => neu.get(x.id) === x.s)) return null;
  return { ...PLAN, l: PLAN.l.map((x) => (neu.has(x.id) ? { ...x, s: neu.get(x.id) } : x)) };
}
// Stand vor und nach dem letzten Ausgleichen. „Rückgängig“ gibt es, bis sich am Plan etwas ändert.
let PVOR = null;
function planAusgleichen() {
  const nach = planAusgleich(planRechnung());
  if (!nach) return;
  PVOR = { vor: PLAN, nach };
  PLAN = nach;
}
function planZurueck() {
  if (PVOR?.nach === PLAN) PLAN = PVOR.vor;
  PVOR = null;
}
const ausgleichTeil = (R) =>
  PVOR?.nach === PLAN
    ? '<p class="mu" style="margin-top:12px">Käufe im gleichen Verhältnis angepasst, nur ganze Stücke.</p><button class="b" data-a="pzur" style="margin-top:8px">Ausgleichen rückgängig machen</button>'
    : planAusgleich(R)
      ? '<button class="b v" data-a="paus" style="margin-top:12px;width:100%">Käufe ausgleichen</button><p class="mu" style="margin-top:8px">Passt alle Käufe im gleichen Verhältnis an, damit Verkäufe und neues Geld sie genau bezahlen.</p>'
      : '';

// ---- Ansicht ----
const prozentText = (p) => `${de(p, p % 1 ? 1 : 0)}\u00a0%`;
// falsch: Grund, warum der Schritt nicht mitzählt
const planZeile = (x, falsch) =>
  `<button class="zeile wahl" data-a="pedit" data-v="${esc(x.id)}"><span>${x.art === 'v' ? 'Verkauf' : 'Kauf'} ${esc(planName(x))}<br><span class="mu">${falsch || `${x.p > 0 ? `${prozentText(x.p)} vom Geld, ` : ''}${stk(x)} zu ${eur(x.k)}`}</span></span><b>${falsch ? '–' : VE(x.art === 'v' ? x.s * x.k : -x.s * x.k)}</b></button>`;
// Tabelle „heute, danach“
const vorNach = (l) =>
  `<div class="vn"><span></span><span class="mu">heute</span><span class="mu">danach</span>${l.map(([n, a, b]) => `<span>${n}</span><span>${a}</span><b>${b}</b>`).join('')}</div>`;
function planErgebnis(R) {
  const feld = bnWort(),
    { vor, nach, nj } = R,
    mehr = nach[feld] - vor[feld],
    anteil = (B, f) => {
      const top = [...B.P].sort((a, b) => b[f] - a[f])[0];
      return top && sum(B.P, f) > 0 ? `${PZ(top[f] / sum(B.P, f), 0)}<br><small>${esc(top.n)}</small>` : '–';
    },
    ren = (B) => (B.wert ? PZ(B[feld] / B.wert) : '–'),
    nettoMehr = nach.netto - vor.netto;
  // nur ohne neues Geld eine faire Rechnung, sonst käme das Mehr auch aus dem frischen Geld
  const zurueck =
    !PLAN.geld && R.steuer >= 1 && nettoMehr >= 1
      ? `<p class="mu" style="margin-top:12px">Die ${eur(R.steuer, 0)} Steuern holt die höhere Netto-Dividende in etwa ${de(R.steuer / nettoMehr, 1)} Jahren wieder herein, Kursänderungen nicht gerechnet.</p>`
      : '';
  return `<section>${kopfBn('Das ändert sich')}<div class="gross">${Math.abs(mehr) < 0.5 ? '0\u00a0€' : VE(mehr)}</div><p>Dividende im Jahr, ${feld}, gerechnet mit dem ganzen Jahr ${nj}.</p>
  ${vorNach([
    [`Dividende ${nj}`, eur(vor[feld], 0), eur(nach[feld], 0)],
    ['pro Monat', eur(vor[feld] / 12, 0), eur(nach[feld] / 12, 0)],
    ['Dividenden&shy;rendite', ren(vor), ren(nach)],
    ['Depotwert', eur(vor.wert, 0), eur(nach.wert, 0)],
    ['Werte im Depot', vor.P.length, nach.P.length],
    ['Größte Position', anteil(vor, 'v'), anteil(nach, 'v')],
    ['Größter Zahler', anteil(vor, feld), anteil(nach, feld)],
  ])}${zurueck}</section>`;
}
function planVerteilung(R) {
  const f = S.pv === 'd' ? bnWort() : 'v',
    gv = sum(R.vor.P, f) || 1,
    gn = sum(R.nach.P, f) || 1,
    alt = new Map(R.vor.P.map((p) => [p.id, p])),
    weg = R.vor.P.filter((p) => !R.nach.P.some((q) => q.id === p.id)).map((p) => ({ ...p, [f]: 0 })),
    l = [...R.nach.P, ...weg].filter((p) => p[f] > 0 || alt.get(p.id)?.[f] > 0).sort((a, b) => b[f] - a[f]),
    mx = Math.max(0.0001, ...l.map((p) => p[f] / gn));
  return `<section><h2>Verteilung danach</h2>${wahl(
    'pv',
    'Verteilung nach',
    S.pv === 'd' ? 'd' : 'w',
    [
      ['w', 'Depotwert'],
      ['d', `Dividende ${bnWort()}`],
    ],
    'margin:8px 0 12px',
  )}${l
    .map((p) => {
      const a = alt.get(p.id)?.[f] || 0,
        gleich = Math.abs(a - p[f]) < 0.5,
        vorher = a ? `${eur(a, 0)}, ${PZ(a / gv)}` : 'nicht im Depot';
      return `<div class="bz"><span>${esc(p.n)}<small>${gleich ? `unverändert ${eur(a, 0)}, heute ${PZ(a / gv)}` : `heute ${vorher}<br>danach ${eur(p[f], 0)}`}</small></span><b>${PZ(p[f] / gn)}</b><i style="width:${(p[f] / gn / mx) * 100}%${WERTE[p.id] ? fb(p.id) : ''}"></i></div>`;
    })
    .join('')}</section>`;
}
// Hinweis zu den Prozenten und der Knopf, um alle Käufe auf einmal aufzuteilen
function prozentTeil(R) {
  const kauf = PLAN.l.filter((x) => x.art === 'k'),
    fest = kauf.some((x) => !(x.p > 0)),
    text = !R.proz
      ? ''
      : fest && R.rest < -0.5
        ? 'Prozente gelten für das ganze Geld. Daneben hast du Käufe mit fester Stückzahl, zusammen ist das zu viel.'
        : `${prozentText(R.proz)} von ${eur(R.geld, 0)} sind verteilt, nur ganze Stücke.${R.proz < ALLES && !fest ? ` ${prozentText(100 - R.proz)} sind noch frei.` : ''}`;
  return `${text && `<p class="mu" style="margin-top:12px">${text}</p>`}${kauf.length ? `<button class="b" data-a="pteil" style="margin-top:12px;width:100%">${R.proz ? 'Prozente ändern' : 'Käufe in Prozent aufteilen'}</button>` : ''}`;
}
V.plan = () => {
  const R = planRechnung(),
    leerer = !PLAN.l.length && !PLAN.geld;
  return `<section class="ganz"><button class="b" data-a="tab" data-v="depot">‹ Depot</button><h1 style="margin-top:14px">Umschichten ausprobieren</h1><p style="margin-top:8px">Nur zum Durchspielen: Dein Depot und Airtable bleiben unverändert.</p>
  <div class="drei-knopf"><button class="b" data-a="pgeld">Neues Geld</button><button class="b" data-a="pneu" data-v="v">Verkauf</button><button class="b" data-a="pneu" data-v="k">Kauf</button></div></section>
  ${
    leerer
      ? '<section class="ganz"><p class="mu">Trag ein, wie viel Geld du neu anlegen oder welche Aktie du verkaufen willst. Danach wählst du, was du dafür kaufst.</p></section>'
      : `<section><h2>Deine Schritte</h2>${PLAN.geld ? `<button class="zeile wahl" data-a="pgeld"><span>Neues Geld</span><b>${VE(PLAN.geld)}</b></button>` : ''}${[
          'v',
          'k',
        ]
          .map((art) =>
            R.gut
              .filter((x) => x.art === art)
              .map((x) => planZeile(x))
              .join(''),
          )
          .join(
            '',
          )}${R.leer.map((x) => planZeile(x, planKurs(x) > 0 ? `${prozentText(x.p)} vom Geld, das reicht nicht für ein Stück` : 'Kurs fehlt, zählt nicht mit')).join('')}${R.schlecht.map((x) => planZeile(x, 'passt nicht mehr zu deinem Bestand und zählt nicht mit')).join('')}
  ${bloecke([
    PLAN.geld > 0 && ['Neues Geld', eur(PLAN.geld, 0)],
    R.erloes > 0 && ['Erlös aus Verkäufen', eur(R.erloes, 0)],
    Math.abs(R.steuer) >= 0.5 && ['Steuern auf Verkäufe', VE(-R.steuer), 'farbig'],
    R.kaeufe > 0 && ['Käufe', VE(-R.kaeufe)],
    [R.rest < -0.5 ? 'Es fehlen' : 'Noch übrig', eur(Math.abs(R.rest) < 0.5 ? 0 : Math.abs(R.rest), 0), 'summe'],
  ])}${prozentTeil(R)}${ausgleichTeil(R)}<button class="b" data-a="pleer" style="margin-top:12px">Alles zurücksetzen</button></section>
  ${R.gut.length ? planErgebnis(R) + planVerteilung(R) : ''}
  <section class="ganz"><p class="mu">${kursText()}. Dividenden für ${R.nj} sind zum Teil geschätzt.</p></section>`
  }`;
};

// ---- Eingabe ----
let PF = null;
// „10.000“ meint bei Geld und Stück zehntausend
const planGeld = () => {
  $('#d').innerHTML =
    `<form id="pf"><h1 style="font-size:26px">Neues Geld</h1><label class="f">Betrag in €<input id="pb" inputmode="decimal" value="${PLAN.geld ? feldzahl(PLAN.geld) : ''}"></label><p id="pm" role="alert" style="font-weight:600"></p><button class="b v" style="height:52px">Übernehmen</button><button type="button" class="b" data-a="zu">Abbrechen</button></form>`;
  PF = { art: 'g' };
  if (!$('#d').open) $('#d').showModal();
};
// Alle Käufe auf einmal in Prozent aufteilen. Ein leeres Feld lässt die feste Stückzahl.
function planTeilen() {
  PF = { art: 'p' };
  $('#d').innerHTML =
    `<form id="pf"><h1 style="font-size:26px">Käufe aufteilen</h1><p>So viel Prozent vom Geld bekommt jede Aktie. Ein leeres Feld lässt die feste Stückzahl.</p>${PLAN.l
      .filter((x) => x.art === 'k')
      .map(
        (x) =>
          `<label class="f">${esc(planName(x))}, in %<input data-p="${esc(x.id)}" inputmode="decimal" autocomplete="off" value="${x.p > 0 ? feldzahl(x.p) : ''}"><span class="mu" data-r="${esc(x.id)}" style="font-weight:400"></span></label>`,
      )
      .join(
        '',
      )}<div class="erg" id="pe"></div><p id="pm" role="alert" style="font-weight:600"></p><button class="b v" style="height:52px">Übernehmen</button><button type="button" class="b" data-a="zu">Abbrechen</button></form>`;
  planTeilFeld();
  if (!$('#d').open) $('#d').showModal();
}
const prozentLies = (e) => Math.max(0, num(e?.value || ''));
// Der Plan mit den Prozenten aus dem offenen Fenster. Ohne Prozent bleibt die zuletzt gerechnete Stückzahl fest.
function planTeilPlan() {
  const jetzt = new Map(planAufteilen(PLAN).l.map((x) => [x.id, x.s]));
  return {
    ...PLAN,
    l: PLAN.l.map((x) => {
      const e = [...document.querySelectorAll('#pf [data-p]')].find((q) => q.dataset.p === x.id);
      if (!e) return x;
      const { p: alt, ...rest } = x,
        p = prozentLies(e);
      return p ? { ...rest, p } : alt ? { ...rest, s: jetzt.get(x.id) || 1 } : x;
    }),
  };
}
const zuViel = (proz) => (proz > 100.0001 ? `Zusammen sind das ${prozentText(proz)}. Mehr als 100 % geht nicht.` : '');
function planTeilFeld() {
  const R = planRechnung(planTeilPlan());
  for (const e of document.querySelectorAll('#pf [data-r]')) {
    const x = R.gut.find((q) => q.id === e.dataset.r);
    e.textContent = x ? `${stk(x)}, ${eur(x.s * x.k, 0)}` : 'reicht nicht für ein Stück';
  }
  $('#pm').textContent = zuViel(R.proz);
  $('#pe').innerHTML = `Zusammen<b>${prozentText(R.proz)}</b>${
    zuViel(R.proz)
      ? `${prozentText(R.proz - 100)} zu viel`
      : R.proz
        ? `von ${eur(R.geld, 0)}, ${R.rest < -0.5 ? `es fehlen ${eur(-R.rest, 0)}` : `${eur(Math.max(0, R.rest), 0)} bleiben übrig`}`
        : 'noch nichts aufgeteilt'
  }`;
}
const feldzahl = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
// Aktien zur Auswahl: verkaufen lässt sich nur, was da ist, kaufen alles mit Kurs
const planAuswahl = (art) =>
  (art === 'v' ? aktiv() : Object.keys(WERTE))
    .filter((id) => holeWert(id).kurs > 0)
    .sort((a, b) => holeWert(a).n.localeCompare(holeWert(b).n));
// Der Plan mit dem Schritt aus dem offenen Fenster
const planMit = (x) => ({ geld: PLAN.geld, l: [...PLAN.l.filter((y) => y.id !== PF.id), ...(x ? [x] : [])] });
const planBestand = (w) => mitK([...K, ...planSchritte(planMit().l.filter((x) => !(x.p > 0))).gut], () => bestand(w));
function planSchritt(x, art) {
  PF = x ? { ...x } : { id: 'p' + Date.now().toString(36), neu: 1, art, w: '', s: '' };
  const verkauf = PF.art === 'v',
    l = planAuswahl(PF.art);
  $('#d').innerHTML = `<form id="pf"><h1 style="font-size:26px">${verkauf ? 'Verkauf' : 'Kauf'} ausprobieren</h1>
  <label class="f">Aktie<select id="pw">${l.map((id) => `<option value="${esc(id)}">${esc(holeWert(id).n)}</option>`).join('')}${verkauf ? '' : `<option value="${NEUER}">Andere Aktie</option>`}</select></label>
  <div id="po" style="display:contents"></div>
  <label class="f h">Stück<input id="ps" inputmode="decimal" value="${PF.s ? feldzahl(PF.s) : ''}"></label><label class="f h">Betrag in €<input id="pb" inputmode="decimal"></label>
  ${verkauf ? '' : `<label class="f">oder Prozent vom Geld<input id="pp" inputmode="decimal" autocomplete="off" placeholder="freiwillig, zum Beispiel 20" value="${PF.p > 0 ? feldzahl(PF.p) : ''}"></label>`}
  <button type="button" class="b" data-a="pviel" id="pv"></button>
  <div class="erg" id="pe"></div><p id="pm" role="alert" style="font-weight:600"></p>
  <button class="b v" style="height:52px">Übernehmen</button><button type="button" class="b" data-a="zu">Abbrechen</button>${PF.neu ? '' : '<button type="button" class="b" data-a="pdel">Schritt löschen</button>'}</form>`;
  $('#pw').value = PF.name ? NEUER : PF.w;
  if (!$('#pw').value) $('#pw').selectedIndex = 0;
  planFeld(PF.p > 0 ? 'pp' : 'ps');
  if (!$('#d').open) $('#d').showModal();
}
// Liest das Fenster aus
function planLies() {
  const anders = $('#pw').value === NEUER,
    p = prozentLies($('#pp')),
    x = { id: PF.id, art: PF.art, w: $('#pw').value, s: zahl($('#ps').value), ...(p && { p }) };
  return anders
    ? {
        ...x,
        w: 'neu' + PF.id,
        name: $('#pn').value.trim() || 'Andere Aktie',
        kurs: num($('#pk').value),
        dps: num($('#pd').value),
        mon: [6],
      }
    : x;
}
// was: das Feld, in dem gerade getippt wurde. Stück und Betrag rechnen sich gegenseitig aus, Prozent füllt beide.
// Wer danach Stück oder Betrag ändert, hat wieder eine feste Stückzahl.
function planFeld(was) {
  if (PF.art === 'g') return;
  if (PF.art === 'p') return planTeilFeld();
  const anders = $('#pw').value === NEUER,
    po = $('#po');
  if (anders && !po.innerHTML)
    po.innerHTML = `<label class="f" style="grid-column:1/-1">Name<input id="pn" maxlength="60" value="${esc(PF.name || '')}"></label><label class="f h">Kurs, €<input id="pk" inputmode="decimal" value="${PF.kurs ? feldzahl(PF.kurs) : ''}"></label><label class="f h">Dividende im Jahr, €<input id="pd" inputmode="decimal" value="${PF.dps ? String(PF.dps).replace('.', ',') : ''}"></label>`;
  if (!anders) po.innerHTML = '';
  if ((was === 'ps' || was === 'pb') && $('#pp')) $('#pp').value = '';
  let x = planLies();
  const kurs = planKurs(x);
  if (x.p) {
    const s = planAufteilen(planMit(x)).l.find((q) => q.id === x.id).s;
    $('#ps').value = s ? feldzahl(s) : '';
    x = planLies();
  }
  // bei einem Betrag nur ganze Stücke, so wie an der Börse
  if (was === 'pb') $('#ps').value = kurs ? Math.floor(zahl($('#pb').value) / kurs + 1e-9) || '' : '';
  else $('#pb').value = x.s && kurs ? feldzahl(x.s * kurs) : '';
  x = planLies();
  const verkauf = x.art === 'v',
    da = verkauf ? planBestand(x.w) : 0,
    ohne = planRechnung(planMit()),
    knopf = $('#pv');
  const viel = verkauf ? da : kurs ? Math.max(0, Math.floor(ohne.rest / kurs)) : 0;
  knopf.hidden = !(viel > 0);
  knopf.dataset.v = viel;
  knopf.textContent = verkauf ? `Alle ${stk({ s: viel })}` : `Rest anlegen, ${stk({ s: viel })}`;
  const zuviel = verkauf && x.s > da + 1e-9;
  $('#pm').textContent = x.p ? zuViel(planProzent(planMit(x).l)) : '';
  if (!(x.s > 0) || !kurs || zuviel) {
    $('#pe').innerHTML = zuviel
      ? `Du hast nur<b>${stk({ s: da })}</b>`
      : `Kurs<b>${kurs ? eur(kurs) : 'fehlt'}</b>${verkauf ? `${stk({ s: da })} im Depot` : x.p && kurs ? 'das Geld reicht noch nicht für ein Stück' : `${eur(Math.max(0, ohne.rest), 0)} noch frei`}`;
    return;
  }
  const mit = planRechnung(planMit(x)),
    feld = bnWort(),
    d = mit.nach[feld] - ohne.nach[feld],
    st = mit.steuer - ohne.steuer;
  $('#pe').innerHTML =
    `Dividende ${mit.nj}, ${feld}<b>${VE(d)} im Jahr</b>${verkauf ? `${eur(x.s * kurs, 0)} Erlös${Math.abs(st) >= 0.5 ? `, ${st > 0 ? 'davon' : 'dazu'} ${eur(Math.abs(st), 0)} Steuern${st > 0 ? '' : ' zurück'}` : ', keine Steuern'}` : `${eur(x.s * kurs, 0)} Einsatz, ${PZ(d / (x.s * kurs))} Dividendenrendite`}`;
}
function planSpeichern(e) {
  e.preventDefault();
  if (PF.art === 'g') PLAN = { ...PLAN, geld: Math.max(0, zahl($('#pb').value)) };
  else if (PF.art === 'p') {
    const neu = planTeilPlan();
    if (zuViel(planProzent(neu.l))) return;
    PLAN = neu;
  } else {
    const x = planLies(),
      f = $('#pm');
    if (!(planKurs(x) > 0)) return (f.textContent = 'Bitte einen Kurs über 0 eintragen.');
    if (x.p && zuViel(planProzent(planMit(x).l))) return;
    if (!(x.s > 0) && !x.p)
      return (f.textContent = 'Bitte Stückzahl oder Betrag eintragen, mindestens für eine Aktie.');
    if (x.art === 'v' && x.s > planBestand(x.w) + 1e-9)
      return (f.textContent = `Du hast nur ${stk({ s: planBestand(x.w) })}.`);
    PLAN = planMit(x);
  }
  $('#d').close();
  planMerke();
}
const planMerke = () => {
  if (bereit) merke();
  zeig();
};
// Beim Start zurücklesen, was auf dem Gerät liegt
const planLaden = (d) => {
  if (!d || !Array.isArray(d.l)) return;
  PLAN = {
    geld: d.geld > 0 ? +d.geld : 0,
    l: d.l.filter(
      (x) => x && x.id && x.w && (x.art === 'k' || x.art === 'v') && (x.s > 0 || (x.art === 'k' && x.p > 0)),
    ),
  };
};
