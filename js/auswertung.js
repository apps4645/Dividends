'use strict';
// Auswertung des Depots (Reiter „Analyse“, Ansicht „Depot“).

const anaTab = () =>
  `<div class="jahre" role="group" aria-label="Analyse" style="margin-bottom:18px"><button data-a="ana" data-v="d" aria-pressed="${S.ana !== 'w'}">Dividenden</button><button data-a="ana" data-v="w" aria-pressed="${S.ana === 'w'}">Depot</button></div>`;
// Steuern auf Verkäufe als Zeile, nur wenn es welche gibt
const stZeile = (st, n = 0) =>
  Math.abs(st) < 0.005
    ? ''
    : `<div class="zeile"><span>${st < 0 ? 'Steuererstattung aus Verkäufen' : 'Steuern auf Verkäufe'}</span><span>${VE(-st, n)}</span></div>`;
// Was beim Total Return fehlt oder nur angenommen ist
const trHinweis = (art, ohne, id) => {
  const t = [
    ohne.length
      ? `Nicht dabei: ${ohne.map(esc).join(', ')}. Dort fehlt der ${art === 'j' ? 'Vorjahreskurs' : 'Kaufkurs'}.`
      : '',
    art === 'j'
      ? 'Gerechnet mit deinen heutigen Stückzahlen und Wechselkursen.'
      : angenommen(id)
        ? 'Einige Kauftage sind angenommen, deshalb sind die Dividenden und die Rendite pro Jahr nur ungefähr.'
        : '',
    !S.netto
      ? ''
      : art === 'j'
        ? 'Netto gilt hier nur für die Dividenden.'
        : 'Netto sind die Steuern auf Dividenden und auf verkaufte Aktien abgezogen. Für Aktien, die du noch hast, fällt die Steuer auf den Kursgewinn erst beim Verkauf an.',
  ].filter(Boolean);
  return t.length ? `<p class="mu" style="margin-top:12px">${t.join(' ')}</p>` : '';
};
const verkauftTeil = () => {
  const l = verkauft().map((id) => ({
    id,
    w: holeWert(id),
    e: ertrag(id, 'k'),
    d: K.filter((k) => k.w === id && k.art === 'v')
      .map((k) => k.d)
      .sort()
      .at(-1),
  }));
  l.sort((a, b) => (a.d < b.d ? 1 : -1));
  return l.length
    ? `<section class="ganz"><h2>Verkauft</h2>${l.map((q) => `<button class="zeile" data-a="wert" data-v="${esc(q.id)}"><span><b>${pkt(q.id)}${esc(q.w.n)}</b><br><span class="mu">verkauft am ${dat(q.d, 1)}</span></span><span style="text-align:right"><b>${q.e ? VE(q.e.ges) : 'offen'}</b><br><span class="mu">${q.e ? VZ(q.e.pz) : 'Kaufkurs fehlt'}</span></span></button>`).join('')}<p class="mu">Kursgewinn und Dividenden ${bnWort()} zusammen. Sie zählen nicht zum Depotwert.</p></section>`
    : '';
};
function depotAna() {
  const nj = naechstesJahr();
  const P = aktiv()
    .map((id) => {
      const p = pos(id),
        w = p.w,
        d = termine(id)
          .filter((t) => t.pay.startsWith(nj))
          .reduce((a, t) => a + t.dps, 0);
      return {
        id,
        ...p,
        d,
        div: d * p.s,
        kgv: w.gw ? w.kurs / w.gw : null,
        aus: w.gw ? d / w.gw : null,
        ren: d / w.kurs,
        ver: w.alt ? w.kurs / w.alt - 1 : null,
      };
    })
    .sort((a, b) => b.v - a.v);
  const V0 = sum(P, 'v') || 1,
    mg = P.filter((p) => p.kgv),
    gew = mg.reduce((a, p) => a + p.s * p.w.gw, 0),
    kgv = gew ? sum(mg, 'v') / gew : 0,
    ma = P.filter((p) => p.ver != null),
    alt = ma.reduce((a, p) => a + p.s * p.w.alt, 0),
    plus = sum(ma, 'v') - alt,
    div = sum(P, 'div');
  const tk = ertraege('k'),
    tv = ertraege('v'),
    tg = ertraege('g'),
    ta = S.tr === 'j' ? 'j' : 'k',
    tr = ta === 'j' ? ertraege('j') : tk,
    tm = Math.max(0.001, ...tr.l.map((e) => Math.abs(e.pz)));
  const art = S.dauf || 'n',
    gr = {};
  for (const p of P) {
    const n = gruppe(p.w, art);
    gr[n] = (gr[n] || 0) + p.v;
  }
  const GR = Object.entries(gr).sort((a, b) => b[1] - a[1]),
    fremd = GR.filter(([n]) => n !== 'Euro')[0];
  const K = {
    kgv: {
      n: 'KGV',
      f: (v) => de(v, 1),
      t: 'Kurs geteilt durch den erwarteten Gewinn je Aktie. Niedrig heißt günstig, oft aber auch, dass der Markt sinkende Gewinne erwartet.',
      g: kgv,
      auf: 1,
    },
    ren: {
      n: 'Div.-Rendite',
      f: (v) => PZ(v),
      t: `Erwartete Dividende ${nj} vor Steuern, gemessen am heutigen Kurs.`,
      g: div / V0,
    },
    aus: {
      n: 'Quote',
      f: (v) => PZ(v, 0),
      t: `Ausschüttungsquote: Anteil des erwarteten Gewinns, der ${nj} als Dividende fließt. Über 100 % zahlt eine Firma mehr aus, als sie verdient.`,
      g: gew ? sum(mg, 'div') / gew : 0,
    },
    ver: {
      n: '1 Jahr',
      f: (v) => VZ(v),
      t: 'Kursveränderung in rund einem Jahr, ohne Dividenden und ohne Währungseffekt.',
      g: alt ? plus / alt : 0,
    },
  };
  const q = S.kz || 'kgv',
    k = K[q],
    R = P.filter((p) => p[q] != null).sort((a, b) => (k.auf ? a[q] - b[q] : b[q] - a[q])),
    mx = Math.max(0.001, ...R.map((p) => Math.abs(p[q])));
  const hoch = mg.filter((p) => p.aus > 1),
    g3 = P.slice(0, 3);
  return `<section class="ganz">${anaTab()}<p>Dein Depot ist heute wert</p><div class="gross">${eur(V0, 0)}</div><p style="margin:6px 0 16px">${alt ? `Das sind ${eur(Math.abs(plus), 0)} ${plus >= 0 ? 'mehr' : 'weniger'} als vor einem Jahr, gerechnet mit deinen heutigen Stückzahlen und Wechselkursen.` : ''}</p>
  <div class="kz"><button data-a="det" data-v="ver|">Kursänderung in einem Jahr<b>${alt ? VZ(plus / alt) : '–'}</b></button><button data-a="det" data-v="kgv|">KGV des Depots<b>${kgv ? de(kgv, 1) : '–'}</b></button><button data-a="det" data-v="renk|">Dividendenrendite ${nj}<b>${PZ(div / V0)}</b></button><button data-a="det" data-v="trk|">Total Return seit Kauf<b>${tk.pz == null ? 'offen' : VZ(tk.pz)}</b></button></div></section>
  ${tg.l.length ? `<section><div class="fl" style="margin-bottom:8px"><h2 style="margin:0">Gesamtrendite</h2>${bn()}</div><p class="les">Alles seit dem ersten Kauf im ${M[+ersterKauf(tg.l.map((e) => e.id)).slice(5, 7) - 1]} ${ersterKauf(tg.l.map((e) => e.id)).slice(0, 4)}, auch die verkauften Aktien.</p><div class="kz"><button data-a="det" data-v="trg|">Insgesamt<b>${VZ(tg.pz)}</b></button><button data-a="det" data-v="trp|">Pro Jahr<b>${tg.pa == null ? '–' : VZ(tg.pa)}</b></button></div><div class="zeile" style="margin-top:12px"><span>Kursgewinne im Depot</span><span>${VE(tk.kurs)}</span></div>${tv.l.length ? `<div class="zeile"><span>Kursgewinne aus Verkäufen</span><span>${VE(tv.kurs)}</span></div>` : ''}<div class="zeile"><span>Gezahlte Dividenden ${bnWort()}</span><span>${VE(tg.div)}</span></div>${stZeile(tg.st)}<div class="zeile"><b>Zusammen</b><b>${VE(tg.ges)}</b></div>${trHinweis('k', tg.ohne)}</section>` : ''}
  <section><h2>Total Return je Aktie im Depot</h2><p class="les">Kursgewinn und gezahlte Dividenden ${bnWort()} zusammen${S.netto && ta === 'k' ? ', abzüglich Steuern auf Verkäufe' : ''}.</p><div class="jahre" role="group" aria-label="Zeitraum" style="margin:8px 0 12px">${[
    ['k', 'Seit Kauf'],
    ['j', 'Ein Jahr'],
  ]
    .map(([i, n]) => `<button data-a="tr" data-v="${i}" aria-pressed="${ta === i}">${n}</button>`)
    .join('')}</div>${
    tr.l.length
      ? `<div class="gross">${VZ(tr.pz)}</div>
  <div class="drei"><div><b>${VE(tr.kurs)}</b><br>Kurs</div><div><b>${VE(tr.div)}</b><br>Dividenden ${bnWort()}</div><div><b>${VE(tr.ges)}</b><br>zusammen</div></div>
  ${stZeile(tr.st)}
  ${[...tr.l]
    .sort((a, b) => b.pz - a.pz)
    .map(
      (e) =>
        `<button class="bz" data-a="det" data-v="tr${ta}|${esc(e.id)}"><span>${esc(e.w.n)}<small>Kurs ${VE(e.kurs)}<br>Dividenden ${VE(e.div)}${Math.abs(e.st) < 0.5 ? '' : `<br>Steuern auf Verkäufe ${VE(-e.st)}`}</small></span><b>${VZ(e.pz)}</b><i style="width:${(Math.abs(e.pz) / tm) * 100}%${fb(e.id)}${e.pz < 0 ? ';background:var(--ann)' : ''}"></i></button>`,
    )
    .join('')}`
      : ''
  }${ta === 'k' && verkauft().length ? `<button class="zeile" data-a="det" data-v="trv|" style="margin-top:12px"><span>Dazu verkaufte Aktien</span><b>${tv.pz == null ? 'ansehen' : VE(tv.ges)}</b></button>` : ''}${trHinweis(ta, tr.ohne)}</section>
  <section><h2>Worin steckt dein Geld?</h2><p class="les">${
    P.length > 3
      ? `${g3
          .map((p) => esc(p.w.n))
          .join(', ')
          .replace(/, ([^,]*)$/, ' und $1')} machen ${PZ(sum(g3, 'v') / V0, 0)} des Depots aus.`
      : ''
  }</p><div class="jahre" role="group" aria-label="Aufteilung" style="margin-bottom:12px">${[
    ['n', 'Wert'],
    ['b', 'Branche'],
    ['w', 'Währung'],
  ]
    .map(([i, n]) => `<button data-a="dauf" data-v="${i}" aria-pressed="${art === i}">${n}</button>`)
    .join('')}</div>
  ${kacheln(art === 'n' ? P.map((p) => ({ n: p.w.n, v: p.v, c: farbe(p.id), z: `data-a="det" data-v="pw|${esc(p.id)}"`, f: (v) => eur(v, 0) })) : gruppenK(P, art, 'v', 'pg', (v) => eur(v, 0)), art === 'n' ? 430 : 320)}${art === 'w' && fremd ? `<p class="les" style="margin-top:12px">Verliert ${fremd[0] === 'US-Dollar' ? 'der US-Dollar' : 'das Britische Pfund'} 10 % gegenüber dem Euro, sinkt dein Depotwert rechnerisch um ${eur(fremd[1] * 0.1, 0)}.</p>` : ''}</section>
  <section><h2>Wie sind die Aktien bewertet?</h2><div class="jahre" role="group" aria-label="Kennzahl" style="margin:8px 0 12px">${Object.entries(
    K,
  )
    .map(
      ([i, x]) => `<button data-a="kz" data-v="${i}" aria-pressed="${q === i}" style="padding:0 4px">${x.n}</button>`,
    )
    .join('')}</div><p class="les">${k.t}</p>
  <button class="bz" style="font-weight:700" data-a="det" data-v="${q === 'ren' ? 'renk' : q}|"><span>Dein Depot</span><b>${k.f(k.g)}</b></button>
  ${R.map((p) => `<button class="bz" data-a="det" data-v="${q === 'ren' ? 'renk' : q}|${esc(p.id)}"><span>${esc(p.w.n)}${p.w.art && (q === 'kgv' || q === 'aus') ? ` <span class="mu">(${esc(p.w.art)})</span>` : ''}</span><b>${k.f(p[q])}</b><i style="width:${(Math.abs(p[q]) / mx) * 100}%${p[q] < 0 || (q === 'aus' && p[q] > 1) ? ';background:var(--ann)' : ''}${fb(p.id)}"></i></button>`).join('')}
  ${(q === 'kgv' || q === 'aus') && P.some((p) => p.w.art === 'FFO') ? '<p class="mu" style="margin-top:10px">FFO ist die übliche Gewinngröße für Immobilienfirmen und steht dort statt des Gewinns.</p>' : ''}</section>
  <section><h2>Was auffällt</h2>${[
    ...hoch.map(
      (p) =>
        `<b>${esc(p.w.n)}</b> dürfte ${nj} mehr ausschütten, als für die Firma an Gewinn erwartet wird (${PZ(p.aus, 0)}).`,
    ),
    ...P.flatMap((p) => (p.w.merk || []).map((x) => `<b>${esc(p.w.n)}:</b> ${esc(x)}`)),
    ...P.filter((p) => p.w.gebot > 0).map(
      (p) =>
        `<b>${esc(p.w.n)}:</b> Zum Angebotspreis wären deine Aktien ${eur(p.s * p.w.gebot, 0)} wert, das sind ${eur(Math.abs(p.s * p.w.gebot - p.v), 0)} ${p.s * p.w.gebot >= p.v ? 'mehr' : 'weniger'} als heute.`,
    ),
  ]
    .map((t) => `<p style="padding:10px 0;border-top:1px solid var(--ln)">${t}</p>`)
    .join('')}
  <p class="mu" style="padding-top:10px;border-top:1px solid var(--ln)">${kursText()}. Schätzungen können falsch liegen. Das ist keine Anlageberatung.</p></section>`;
}
