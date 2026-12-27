'use strict';
// Farben je Aktie, Kachelflächen und die Ansichten Übersicht, Kalender und Depot.

// ---- Jede Aktie hat überall dieselbe Farbe ----
const FARB = [
  '#8CC4F0',
  '#F5BE4B',
  '#C6A6EE',
  '#8FD3A0',
  '#F59BBF',
  '#F28E6B',
  '#E0D45C',
  '#76CFC6',
  '#B9C2D9',
  '#D9A679',
  '#A9D65C',
  '#E3A0E0',
  '#9FB0F5',
  '#F2CDB0',
  '#7FBE9B',
  '#DCCBF7',
  '#F3A3A3',
  '#BFE3F2',
  '#C9BE94',
  '#F7D3EA',
  '#8FE0E8',
  '#CDB4A6',
];
const farbe = (id) => FARB[(E.farben?.[id] ?? 0) % FARB.length],
  fb = (id) => `;background-color:${farbe(id)}`;
function farben() {
  const f = E.farben || (E.farben = {});
  let neu = false;
  const nachName = (l) => l.sort((a, b) => holeWert(a).n.localeCompare(holeWert(b).n));
  for (const id of [...nachName(ids()), ...nachName(gemerkt())])
    if (f[id] == null) {
      const u = new Set(Object.values(f));
      let i = 0;
      while (u.has(i)) i++;
      f[id] = i;
      neu = true;
    }
  if (neu && bereit) merke();
}
const pkt = (id) => `<i class="pkt" style="background:${farbe(id)}"></i>`;
// Was in einer Kachelfläche unter „Weitere“ zusammengefasst ist, für das Fenster „rest“
let RESTE = [];
// Flächen im Verhältnis zum Betrag (squarified treemap) in einem Feld von W mal H
function aufteilen(l, W, H) {
  const F = (W * H) / l.reduce((a, q) => a + q.v, 0),
    R = [];
  let x = 0,
    y = 0,
    w = W,
    h = H,
    i = 0;
  while (i < l.length) {
    const k = Math.min(w, h);
    let row = [],
      su = 0,
      best = Infinity;
    while (i < l.length) {
      const a = l[i].v * F,
        s2 = su + a,
        g = Math.max(...row.map((q) => q.a), a),
        m = Math.min(...row.map((q) => q.a), a),
        z = Math.max((k * k * g) / (s2 * s2), (s2 * s2) / (k * k * m));
      if (row.length && z > best) break;
      best = z;
      row.push({ q: l[i], a });
      su = s2;
      i++;
    }
    const d = su / k;
    let o = 0;
    for (const { q, a } of row) {
      const e = a / d;
      R.push(w >= h ? { q, x, y: y + o, w: d, h: e } : { q, x: x + o, y, w: e, h: d });
      o += e;
    }
    if (w >= h) {
      x += d;
      w -= d;
    } else {
      y += d;
      h -= d;
    }
  }
  return R;
}
// Schrift des Betrags in einer Kachel. Auf einem Handy bleiben rund 86 % der gedachten Breite, davon gehen Rand und Rahmen ab. Auf dem Tablet stimmt die Breite genau.
const riesig = (w, h) => LAGE.breit && w > 230 && h > 150;
function betragSchrift({ q, w, h }) {
  const eng = w < 84 || h < 52,
    platz = w * (LAGE.breit ? 1 : 0.86) - (eng ? 14 : 22);
  return Math.min(
    riesig(w, h) ? 46 : w > 150 && h > 95 ? 32 : w > 92 && h > 66 ? 20 : 15,
    platz / (q.f(q.v).length * 0.57),
    eng ? h / 3.2 : 99,
  );
}
// Kacheln in einem Feld der Breite W, auf dem Handy gedachte 350 px. Jede zeigt ihren Betrag. Die kleinsten kommen so lange unter „Weitere“, bis er überall lesbar hineinpasst.
function kacheln(l, H, W = bildBreite()) {
  l = l.filter((q) => q.v > 0).sort((a, b) => b.v - a.v);
  if (!l.length) return '<p class="mu">Hier gibt es noch nichts zu zeigen.</p>';
  let R = aufteilen(l, W, H);
  for (let n = 2; n < l.length - 1 && R.some((k) => betragSchrift(k) < 11 || k.h < 42); n++) {
    const klein = l.slice(-n),
      rest = {
        n: `Weitere ${n}`,
        v: klein.reduce((a, q) => a + q.v, 0),
        f: klein[0].f,
        c: '#B9C2D9',
        z: `data-a="det" data-v="rest|${RESTE.length}"`,
        klein,
      };
    R = aufteilen(
      [...l.slice(0, -n), rest].sort((a, b) => b.v - a.v),
      W,
      H,
    );
  }
  // Lässt sich nichts mehr zusammenfassen, bekommen sehr kleine Beträge eine Mindestfläche, sonst ragt ihr Text hinaus
  const eng = () => R.some((k) => betragSchrift(k) < 9.5 || k.w < 48 || k.h < 40),
    basis = R.map((k) => k.q).sort((a, b) => b.v - a.v),
    alles = sum(basis);
  for (let teil = 0.06; teil < 0.25 && teil * basis.length < 0.9 && eng(); teil += 0.04)
    R = aufteilen(
      basis.map((q) => ({ v: Math.max(q.v, alles * teil), q })),
      W,
      H,
    ).map((k) => ({ ...k, q: k.q.q }));
  const rest = R.find((k) => k.q.klein);
  if (rest) RESTE.push(rest.q);
  return `<div class="ks" style="height:${H}px">${R.map(({ q, x, y, w, h }) => {
    const gr = riesig(w, h) ? 3 : w > 150 && h > 95 ? 2 : w > 92 && h > 66 ? 1 : 0,
      eng = w < 84 || h < 52,
      n = q.f(q.v),
      // lange Wörter wie „Telekommunikation“ kleiner setzen, bis sie in die Zeile passen
      wort = Math.max(...q.n.split(/[\s-]/).map((t) => t.length)),
      fs = Math.max(10, Math.min(eng ? 11 : [12.5, 15, 19, 24][gr], (w * 0.88 - (eng ? 10 : 20)) / (wort * 0.55))),
      fa = Math.max(9, betragSchrift({ q, w, h })),
      streifen = q.teile && h > 80,
      zeilen = Math.max(1, Math.floor((h - 22 - fa * 1.15 - (streifen ? 14 : 0)) / (fs * 1.12))),
      einzeilig = eng && zeilen < 2,
      name = einzeilig ? q.n.split(' ')[0] : q.n,
      stil = einzeilig
        ? 'display:block;white-space:nowrap;text-overflow:ellipsis;hyphens:manual;overflow-wrap:normal'
        : `-webkit-line-clamp:${zeilen}`,
      teile = streifen
        ? `<u>${q.teile.map((t) => `<i style="flex:${t.v};background:${farbe(t.id)}"></i>`).join('')}</u>`
        : '';
    return `<button class="ka" ${q.z} aria-label="${esc(q.n)}, ${esc(n)}" title="${esc(q.n)}, ${esc(n)}" style="left:${(x / W) * 100}%;top:${(y / H) * 100}%;width:${(w / W) * 100}%;height:${(h / H) * 100}%;background-color:${q.c}${eng ? ';padding:5px' : ''}"><span style="font-size:${fs.toFixed(1)}px;${stil}">${esc(name)}</span><div><b style="font-size:${fa.toFixed(1)}px">${n}</b>${teile}</div></button>`;
  }).join('')}</div>`;
}
// Dividenden nach der Währung, in der die Firma zahlt. Sie kann von der Währung des Kurses abweichen: ein Eintrag je Aktie und Währung.
const nachZahlwaehrung = (P, L) =>
  P.flatMap((p) => {
    const g = {};
    for (const z of L) if (z.id === p.id) g[z.u || '€'] = (g[z.u || '€'] || 0) + z.v;
    return Object.entries(g).map(([u, div]) => ({ ...p, div, w: { ...p.w, u } }));
  });
// Gruppen (Branche, Währung) tragen die Farbe ihrer größten Aktie, der Streifen unten zeigt alle Aktien darin
const gruppenK = (P, art, feld, z, f) => {
  const g = {};
  for (const p of P) if (p[feld] > 0) (g[gruppe(p.w, art)] ??= []).push({ id: p.id, v: p[feld] });
  return Object.entries(g).map(([n, t]) => {
    t.sort((a, b) => b.v - a.v);
    return {
      n,
      v: t.reduce((a, q) => a + q.v, 0),
      c: farbe(t[0].id),
      teile: t.length > 1 ? t : null,
      z: `data-a="det" data-v="${z}|${esc(n)}"`,
      f,
    };
  });
};
// Säule aus Farbstücken je Aktie. Sie ist immer genau so hoch wie ihr Betrag, die Lücken zwischen den Stücken gehen von den Stücken ab.
const stapel = (l, mx, H) => {
  const g = {},
    hoch = (sum(l) / mx) * H;
  for (const z of l) {
    const k = z.id + '|' + (z.st === 'est' ? 1 : 0);
    g[k] = (g[k] || 0) + z.v;
  }
  const teile = Object.entries(g)
    .map(([k, v]) => {
      const i = k.lastIndexOf('|');
      return { id: k.slice(0, i), e: k.slice(i + 1) === '1', v };
    })
    .sort((a, b) => b.e - a.e || (E.farben[b.id] || 0) - (E.farben[a.id] || 0))
    .map(
      (q) => `<i class="${q.e ? 'ges' : ''}" style="flex-grow:${q.v.toFixed(2)};background-color:${farbe(q.id)}"></i>`,
    );
  return teile.length
    ? `<span class="st" style="height:${hoch.toFixed(1)}px;gap:${Math.min(2, (hoch * 0.3) / teile.length).toFixed(2)}px">${teile.join('')}</span>`
    : '';
};

// Monate untereinander, auf breiten Bildschirmen in mehreren Zeitleisten nebeneinander
const jeSpalte = (l) => {
  if (!LAGE.breit) return l.join('');
  const je = 12 / LAGE.leisten;
  return `<div class="leisten">${Array.from({ length: 12 / je }, (_, i) => `<div>${l.slice(i * je, (i + 1) * je).join('')}</div>`).join('')}</div>`;
};

// ---- Ansichten ----
const V = {
  start(A) {
    const L = imZeitraum(A),
      g = sum(L),
      n = A.filter((z) => z.st !== 'paid').slice(0, 4),
      t = (s) => sum(L.filter((z) => z.st === s));
    return `<section>${jahre()}<div class="fl" style="margin-top:16px"><div><h2 style="font-weight:500;font-size:16px;margin:0">${gesamt() ? 'Wer dir bisher wie viel gezahlt hat' : `Wer dir ${S.jahr} wie viel zahlt`}</h2><div class="gross">${eur(g, 0)}</div></div>${bn()}</div><p class="mu" style="margin:6px 0 12px">${
      gesamt()
        ? seitKauf()
        : Object.keys(WORT)
            .filter(t)
            .map((s) => eur(t(s), 0) + ' ' + WORT[s])
            .join(', ')
    }</p>
  ${kacheln(
    ids().map((id) => ({
      n: holeWert(id).n,
      v: sum(L.filter((z) => z.id === id)),
      c: farbe(id),
      z: `data-a="det" data-v="dw|${esc(id)}"`,
      f: (v) => eur(v, 0),
    })),
    LAGE.breit ? Math.min(680, Math.max(440, LAGE.hoch - 215)) : gesamt() ? 640 : 520,
  )}</section>
  <section><h2>Kommt als Nächstes</h2>${n.map((z) => zz(z, 1)).join('') || '<p class="mu">Nichts in Sicht.</p>'}</section>
  ${newsTeil()}
  ${steuerTeil(L)}${rechenTeil()}`;
  },
  // Zeitleiste: je Monat die Summe und jede Zahlung als Kachel, breiter und größer bei mehr Geld
  kalender(A) {
    const L = imJahr(A, S.jahr),
      mx = Math.max(1, ...L.map((z) => z.v)),
      pf = (n, t, w) =>
        `<button data-a="jahr" data-v="${S.jahr + n}" aria-label="${w}" ${S.jahr + n < J0 || S.jahr + n > J1 ? 'disabled' : ''}>${t}</button>`;
    return `<section class="ganz"><div class="fl"><h1>Kalender</h1><div class="jw" role="group" aria-label="Jahr">${pf(-1, '‹', 'Ein Jahr zurück')}<b>${S.jahr}</b>${pf(1, '›', 'Ein Jahr vor')}</div></div>
  <div class="fl" style="margin-top:10px"><div class="gross">${eur(sum(L), 0)}</div>${bn()}</div></section>
  <section class="ganz zl">${jeSpalte(
    M.map((m, i) => {
      const l = imMonat(L, i + 1),
        jetzt = heute.startsWith(`${S.jahr}-${String(i + 1).padStart(2, '0')}`);
      return `<div class="zm" id="m${i + 1}"><button class="zk" data-a="det" data-v="mo|${i + 1}" aria-label="${m} ansehen"><b>${m.slice(0, 3)}</b><span>${l.length}-mal</span>${jetzt ? '<em>jetzt</em>' : ''}</button><div><button class="zs" data-a="det" data-v="mo|${i + 1}">${l.length ? eur(sum(l), 0) : 'keine Zahlung'}</button><div class="zf">${l
        .map(
          (z) =>
            `<button class="${z.st === 'est' ? 'ges' : ''}${z.v > mx * 0.4 ? ' gr' : ''}" data-a="det" data-v="dw|${esc(z.id)}" style="flex-grow:${Math.max(1, Math.round((z.v / mx) * 24))}${fb(z.id)}"><span>${+z.pay.slice(8)}. ${esc(holeWert(z.id).n)}</span><b>${eur(z.v, 0)}</b></button>`,
        )
        .join('')}</div></div></div>`;
    }),
  )}<div>${legende()}</div></section>`;
  },
  depot(A) {
    const P = aktiv().map((id) => pos(id)),
      v = sum(P, 'v'),
      c = sum(P, 'c');
    return `<section class="ganz depotkopf">${depotWahl()}<h2 style="font-weight:500;font-size:16px;margin:0">${P.length} Werte im Depot</h2><div class="gross">${eur(v, 0)}</div><p style="margin-top:6px">${P.some((p) => p.ohne) ? 'Kaufkurse fehlen noch' : eur(c, 0) + ' eingesetzt, ' + (v >= c ? 'plus ' : 'minus ') + eur(Math.abs(v - c), 0)}</p><p class="mu">${kursText()}, umgerechnet in Euro.</p><button class="b" data-a="zuana" style="margin-top:12px">Depot auswerten</button>${E.eins ? '' : ' <button class="b" data-a="tab" data-v="plan" style="margin-top:12px">Umschichten ausprobieren</button>'}</section>
  ${gesamt() ? renditeGesamt() : renditeJahr(A)}${verkauftTeil()}`;
  },
};
// Dividendenrendite je Aktie im gewählten Jahr
function renditeJahr(A) {
  const j = S.jahr,
    kauf = S.bezug === 'kauf',
    jetzt = DIESES,
    L = imJahr(A, j);
  // vergangene Jahre zeigen die Aktien, die du damals hattest
  const P = ids()
      .map((id) => {
        const p = posEnde(id, j),
          Z = L.filter((z) => z.id === id),
          // gemessen wird am Jahresschnitt: unterjährig Gekauftes zählt nur für seine Tage im Depot
          basis = kauf ? (p.ohne ? 0 : p.cz) : p.vz;
        return { id, ...p, div: sum(Z), basis };
      })
      .filter((p) => p.s > 0)
      .sort((a, b) => b.div - a.div || b.v - a.v),
    mit = P.filter((p) => p.basis > 0),
    ges = sum(mit, 'div') / (sum(mit, 'basis') || 1),
    bez = kauf ? 'an deinem durchschnittlichen Kaufkurs' : j < jetzt ? `am Kurs Ende ${j}` : 'am heutigen Kurs';
  return `<section class="ganz"><div class="fl" style="margin-bottom:12px"><h2 style="margin:0;font-size:22px">Dividendenrendite ${j}</h2>${bn()}</div>${jahre()}${wahl(
    'bezug',
    'Dividende gemessen an',
    kauf ? 'kauf' : 'kurs',
    [
      ['kurs', j < jetzt ? 'Auf Jahresendkurs' : 'Auf aktuellen Kurs'],
      ['kauf', 'Auf Kaufkurs'],
    ],
    'margin-top:8px',
  )}
  <p class="les" style="margin-top:12px">${mit.length ? `Im Schnitt <b>${PZ(ges)}</b>, ${bnWort()}, gemessen ${bez}.` : `Für ${j} fehlen noch Kurse.`}${
    mit.length && mit.length < P.length
      ? ` Ohne ${esc(
          P.filter((p) => !(p.basis > 0))
            .map((p) => p.w.n)
            .join(', '),
        )}, weil dort Angaben für ${j} fehlen.`
      : ''
  }${j < jetzt ? ` Gerechnet mit den Aktien, die du Ende ${j} hattest.` : ''}${P.some(anteilig) ? ` Was du ${j} gekauft oder verkauft hast, zählt nur für seine Tage im Depot.` : ''}</p>
  <div class="dk">${P.map((p) => `<button data-a="wert" data-v="${esc(p.id)}" style="background:${farbe(p.id)}"><b>${esc(p.w.n)}</b><span><strong>${p.basis ? PZ(p.div / p.basis) : '–'}</strong>${eur(p.div, 0)} im Jahr<br>${p.basis ? `${kauf ? 'Kaufkurs' : j < jetzt ? 'Kurs Ende ' + j : 'Kurs'} ${eur((kauf ? p.c : p.v) / p.s)}` : kauf && herkunft(p.id) ? 'ohne Kaufpreis erhalten' : kauf && p.ohne ? 'Kaufkurs fehlt' : `Kurs für ${j} fehlt`}<br>${stk(p)}${anteilig(p) ? `<br>${schnittWort(p)}` : ''}<br>Wert ${j < jetzt ? 'damals ' : ''}${eur(p.v, 0)}</span></button>`).join('')}</div></section>`;
}
// Alle gezahlten Dividenden seit dem ersten Kauf, gemessen am Geld für alle Käufe
function renditeGesamt() {
  const G = grundlage(),
    P = ids()
      .map((id) => ({
        id,
        ...pos(id),
        e: ertrag(id, 'k', G),
        div: sum(G.A.filter((z) => z.id === id && z.st === 'paid')),
      }))
      .filter((p) => !herkunft(p.id) || p.div > 0)
      .sort((a, b) => b.div - a.div || b.v - a.v),
    mit = P.filter((p) => p.e).map((p) => p.e),
    ohne = P.filter((p) => p.ohne).map((p) => p.w.n);
  const kachel = (p) =>
    `<button data-a="wert" data-v="${esc(p.id)}" style="background:${farbe(p.id)}"><b>${esc(p.w.n)}</b><span><strong>${p.e ? PZ(p.div / p.e.ein) : '–'}</strong>${p.e ? 'getilgt<br>' : ''}${eur(p.div, 0)} Dividenden<br>${p.e ? `Gekauft für ${eur(p.e.ein, 0)}` : herkunft(p.id) ? 'ohne Kaufpreis erhalten' : 'Kaufkurs fehlt'}<br>${p.s > 0 ? stk(p) : 'verkauft'}</span></button>`;
  return `<section class="ganz"><div class="fl" style="margin-bottom:12px"><h2 style="margin:0;font-size:22px">Dividendenrendite gesamt</h2>${bn()}</div>${jahre()}
  <p class="les" style="margin-top:12px">${eur(sum(P, 'div'), 0)} Dividenden ${bnWort()} hast du bisher bekommen. ${mit.length ? `Damit sind <b>${PZ(sum(mit, 'div') / sum(mit, 'ein'))}</b> deines Kaufwerts durch Dividenden getilgt.` : ''} ${seitKauf()}${ohne.length ? ` In der Prozentzahl fehlen ${ohne.map(esc).join(', ')}, weil der Kaufkurs fehlt.` : ''}</p>
  <div class="dk">${P.map(kachel).join('')}</div></section>`;
}
