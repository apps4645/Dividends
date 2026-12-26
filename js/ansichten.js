'use strict';
// Die Ansichten im Layout „Kuponbogen“ und gemeinsame Bausteine.

// ---- Ansichten ----
const bn = () =>
  `<div class="jahre" role="group" aria-label="Brutto oder netto"><button data-a="bn" data-v="" aria-pressed="${!S.netto}">Brutto</button><button data-a="bn" data-v="1" aria-pressed="${S.netto}">Netto</button></div>`;
const jahre = () =>
  `<div class="jahre" role="group" aria-label="Jahr">${[0, 1, 2, 3, 4].map((i) => `<button data-a="jahr" data-v="${J0 + i}" aria-pressed="${S.jahr === J0 + i}">${J0 + i}</button>`).join('')}</div>`;
const zz = (z, l) =>
  `<button class="zeile" data-a="wert" data-v="${esc(z.id)}"><span>${pkt(z.id)}${esc(holeWert(z.id).n)}<br><span class="mu">${dat(z.pay, l)}, ${WORT[z.st]}, ${de(z.s_, 0)} × ${de(z.dps, 3)} €</span></span><b>${eur(z.v)}</b></button>`;
const leer = `<section class="ganz"><h1>Noch keine Käufe</h1><p style="margin:10px 0 16px">Trag deinen ersten Kauf ein, dann erscheinen hier deine Dividenden.</p><button class="b v" data-a="neu">Kauf eintragen</button></section>`;
const erst = `<section class="ganz"><h1>Einmal einrichten</h1><p style="margin:10px 0 16px">Diese App lädt Depot, Kurse und Dividenden aus deiner privaten Airtable-Base. Dafür braucht sie einmal deinen Airtable-Schlüssel. Er bleibt auf diesem Gerät.</p><button class="b v" data-a="ein">Schlüssel eintragen</button></section>`;
const legende = () =>
  MO()
    ? '<div class="leg"><span><i class="ges" style="background-color:var(--grau)"></i>gestreift: geschätzt</span>'
    : `<div class="leg"><span><i class="paid"></i>gezahlt</span><span><i class="ann"></i>angekündigt</span><span><i class="est"></i>geschätzt</span>`;
const steuerTeil = (L) =>
  `<section><h2>Steuern ${S.jahr}</h2>${[['Dividenden brutto', 'brutto', 1], ['davon steuerfrei durch Pauschbetrag', 'frei', 1], ...(sum(L, 'teil') ? [['davon steuerfrei bei Fonds (Teilfreistellung)', 'teil', 1]] : []), ...(sum(L, 'quelle') ? [['Quellensteuer im Ausland, 15 %', 'quelle', -1]] : []), [sum(L, 'quelle') ? 'Kapitalertragsteuer, Rest auf 25 %' : 'Kapitalertragsteuer, 25 %', 'kest', -1], ['Solidaritätszuschlag, 5,5 % davon', 'soli', -1], ...(E.ki ? [['Kirchensteuer, ' + de(E.ki * 100, 0) + ' %', 'kirche', -1]] : [])].map(([n, q, f]) => `<div class="zeile"><span>${n}</span><span>${f < 0 && sum(L, q) ? '− ' : ''}${eur(sum(L, q))}</span></div>`).join('')}<div class="zeile"><b>Netto</b><b>${eur(sum(L, 'netto'))}</b></div><button class="b" data-a="ein">Steuern einstellen</button></section>`;
const rechenTeil = () =>
  `<section><h2>Womit gerechnet wird</h2><p class="mu">Alle Jahre sind mit den heutigen EZB-Kursen umgerechnet: ${KURSINFO}. Deine Bank hat früher andere Kurse genommen.${K.some((k) => k.an) ? ' Bei einigen Käufen ist der Kauftag angenommen. Tippe im Depot auf einen Wert, um das zu ändern.' : ''}</p></section>`;
const V = {
  start(A) {
    const L = A.filter((z) => z.pay.startsWith(S.jahr)),
      g = sum(L),
      t = (s) => sum(L.filter((z) => z.st === s)),
      n = A.filter((z) => z.st !== 'paid').slice(0, 4);
    return `<section><div style="margin-bottom:16px">${jahre()}</div><div class="fl"><div><h2 style="font-weight:500;font-size:16px;margin:0">Dividenden ${S.jahr}</h2><div class="gross">${eur(g, 0)}</div></div>${bn()}</div>
  <div class="teil" aria-hidden="true">${g ? ['paid', 'ann', 'est'].map((s) => (t(s) ? `<i class="${s}" style="flex:${t(s)}"></i>` : '')).join('') : ''}</div>
  <div class="drei"><div><b>${eur(t('paid'), 0)}</b><br>gezahlt</div><div><b>${eur(t('ann'), 0)}</b><br>angekündigt</div><div><b>${eur(t('est'), 0)}</b><br>geschätzt</div></div></section>
  <section class="bogen">${M.map((m, i) => {
    const l = L.filter((z) => +z.pay.slice(5, 7) === i + 1),
      s = l.some((z) => z.st === 'est') ? 'est' : l.some((z) => z.st === 'ann') ? 'ann' : l.length ? 'paid' : '';
    return `<button class="${s === 'est' ? '' : s}" data-a="monat" data-v="${i + 1}"><span>${m.slice(0, 3)}</span><b>${l.length ? eur(sum(l), 0) : '–'}</b></button>`;
  }).join('')}</section>
  <section><h2>Als Nächstes auf dem Konto</h2>${n.map((z) => zz(z, 1)).join('') || '<p class="mu">Nichts in Sicht.</p>'}</section>
  ${steuerTeil(L)}${rechenTeil()}`;
  },
  kalender(A) {
    const p = S.jahr + '-' + String(S.mon).padStart(2, '0'),
      L = A.filter((z) => z.pay.startsWith(p)),
      X = A.filter((z) => z.ex.startsWith(p));
    let t = '';
    for (let i = (new Date(S.jahr, S.mon - 1, 1).getDay() + 6) % 7; i > 0; i--) t += '<span></span>';
    for (let d = 1; d <= new Date(S.jahr, S.mon, 0).getDate(); d++) {
      const l = L.find((z) => +z.pay.slice(8) === d),
        x = X.some((z) => +z.ex.slice(8) === d);
      t += `<span class="${l ? l.st : ''} ${x && !l ? 'ex' : ''}" ${l ? 'style="font-weight:700"' : ''}>${d}</span>`;
    }
    return `<section><div class="fl" style="margin-bottom:16px"><div><h1>${M[S.mon - 1]} ${S.jahr}</h1><p>${eur(sum(L))} ${S.netto ? 'netto' : 'brutto'}</p></div><div style="display:flex;gap:8px"><button class="b" data-a="m" data-v="-1" aria-label="Voriger Monat">‹</button><button class="b" data-a="m" data-v="1" aria-label="Nächster Monat">›</button></div></div>
  <div class="kal"><div>${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((x) => `<small>${x}</small>`).join('')}</div><div>${t}</div></div>${legende()}<span><i style="border:2px solid var(--rand)"></i>Ex-Tag</span></div></section>
  <section><h2>Zahlungen</h2>${L.map((z) => zz(z)).join('') || '<p class="mu">In diesem Monat zahlt keiner deiner Werte.</p>'}${X.length ? `<h2 style="margin-top:22px">Ex-Tage</h2>${X.map((z) => `<div class="zeile"><span>${esc(holeWert(z.id).n)}<br><span class="mu">Zahlung am ${dat(z.pay, 1)}</span></span><b>${dat(z.ex)}</b></div>`).join('')}<p class="mu">Wer am Tag vor dem Ex-Tag Aktien besitzt, bekommt die Dividende.</p>` : ''}</section>`;
  },
  depot(A) {
    const P = aktiv()
        .map((id) => ({ id, ...pos(id), div: sum(A.filter((z) => z.id === id && z.pay.startsWith(S.jahr))) }))
        .sort((a, b) => b.div - a.div),
      v = sum(P, 'v'),
      c = sum(P, 'c');
    return `<section><div class="fl"><div><h1>${eur(v, 0)}</h1><p>${P.some((p) => p.ohne) ? P.length + ' Werte, Kaufkurse fehlen noch' : eur(c, 0) + ' eingesetzt, ' + (v >= c ? 'plus ' : 'minus ') + eur(Math.abs(v - c), 0)}</p></div>${bn()}</div><p class="mu" style="margin-top:12px">${kursText()}, umgerechnet in Euro.</p><button class="b" data-a="zuana" style="margin-top:12px">Depot auswerten</button></section>
  <section><h2>Dividende ${S.jahr}</h2>${P.map((p) => `<button class="zeile" data-a="wert" data-v="${esc(p.id)}"><span><b>${esc(p.w.n)}</b><br><span class="mu">${de(p.s, p.s % 1 ? 2 : 0)} Stück${p.ohne ? '' : ' zu ' + eur(p.s ? p.o / p.s : 0)}, Wert ${eur(p.v, 0)}</span></span><span style="text-align:right"><b>${eur(p.div, 0)}</b><br><span class="mu">${de(p.ohne ? (p.v ? (p.div / p.v) * 100 : 0) : (p.div / p.c) * 100, 1)} %</span></span></button>`).join('')}<p class="mu">Prozent: Dividende im Jahr, gemessen am ${P.some((p) => p.ohne) ? 'heutigen Kurs, solange der Kaufkurs fehlt' : 'Kaufpreis'}.</p></section>${verkauftTeil()}`;
  },
  ausblick(A) {
    const Y = [0, 1, 2, 3, 4].map((i) => J0 + i),
      G = Y.map((y) => A.filter((z) => z.pay.startsWith(y))),
      mx = Math.max(1, ...G.map((l) => sum(l)));
    const dieses = Math.min(J1, Math.max(J0, +heute.slice(0, 4))),
      v = sum(G[dieses - J0]),
      x = sum(G[J1 - J0]);
    return `<section><div class="fl"><div><h1>${eur(x, 0)} im Jahr ${J1}</h1><p>${dieses === J1 ? 'Weiter reichen die Schätzungen noch nicht.' : `${dieses} sind es ${eur(v, 0)}.`}</p></div>${bn()}</div></section>
  <section><div class="sb">${G.map(
    (l, i) =>
      `<button data-a="det" data-v="yr|${Y[i]}">${eur(sum(l), 0)}${
        MO()
          ? stapel(l, mx, 164)
          : ['est', 'ann', 'paid']
              .map((s) => {
                const w = sum(l.filter((z) => z.st === s));
                return w ? `<i class="${s}" style="height:${(w / mx) * 170}px"></i>` : '';
              })
              .join('')
      }</button>`,
  ).join('')}</div><div class="sbx">${Y.map((y) => `<span>${y}</span>`).join('')}</div>${legende()}</div></section>
  <section><h2>Je Wert</h2>${ids()
    .filter((id) => A.some((z) => z.id === id))
    .map(
      (id) =>
        `<div class="zeile" style="display:block"><b>${pkt(id)}${esc(holeWert(id).n)}</b><div class="sbx">${G.map((l) => `<span>${eur(sum(l.filter((z) => z.id === id)), 0)}</span>`).join('')}</div></div>`,
    )
    .join('')}</section>
  ${ids()
    .filter((i) => WERTE[i]?.gtext)
    .map((i) => `<section>${ueb(WERTE[i])}</section>`)
    .join('')}`;
  },
  analyse(A) {
    if (S.ana === 'w') return depotAna();
    const J = S.jahr,
      L = A.filter((z) => z.pay.startsWith(J)),
      VJ = A.filter((z) => z.pay.startsWith(J - 1)),
      g = sum(L),
      vg = sum(VJ);
    const P = ids()
        .map((id) => ({ id, ...pos(id), div: sum(L.filter((z) => z.id === id)) }))
        .sort((a, b) => b.div - a.div),
      wert = sum(P, 'v') || 1,
      G = g || 1,
      bm = Math.max(0.001, ...P.map((p) => Math.max(p.div / G, p.v / wert)));
    const top = P[0],
      drei = P.slice(0, 3).reduce((a, p) => a + p.div, 0),
      mon = (l) => M.map((m, i) => sum(l.filter((z) => +z.pay.slice(5, 7) === i + 1)));
    const mo = mon(L),
      mm = Math.max(1, ...mo),
      best = mo.indexOf(Math.max(...mo)),
      tief = mo.indexOf(Math.min(...mo));
    const lauf = (l) => {
        let s = 0;
        return mon(l).map((v) => (s += v));
      },
      k1 = lauf(L),
      k0 = lauf(VJ),
      hat = J > J0 && vg > 0,
      km = S.km ?? (J === +heute.slice(0, 4) ? +heute.slice(5, 7) - 1 : 11),
      kx = Math.max(1, k1[11], hat ? k0[11] : 0);
    const X = (i) => 8 + i * (334 / 11),
      Yk = (v) => 170 - (v / kx) * 150,
      linie = (k) => k.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Yk(v).toFixed(1)).join('');
    const gr = {};
    for (const p of P) {
      const n = gruppe(p.w, S.auf === 'w' ? 'w' : 'b');
      gr[n] = (gr[n] || 0) + p.div;
    }
    const GR = Object.entries(gr).sort((a, b) => b[1] - a[1]);
    const wj = Math.max(J, J0 + 1),
      je = (id, j) =>
        termine(id)
          .filter((t) => t.pay.startsWith(j))
          .reduce((a, t) => a + (t.p ?? t.dps), 0);
    const W = P.map((p) => {
        const a = je(p.id, wj - 1),
          b = je(p.id, wj);
        return { n: p.w.n, id: p.id, v: a ? b / a - 1 : 0 };
      }).sort((a, b) => b.v - a.v),
      neg = Math.max(0, ...W.map((x) => -x.v)),
      po = Math.max(0, ...W.map((x) => x.v)),
      sp = neg + po || 1;
    const auf = W.filter((x) => x.v > 0.0005).length,
      ab = W.filter((x) => x.v < -0.0005).length;
    return `<section class="ganz">${anaTab()}<div style="margin-bottom:14px">${jahre()}</div><div class="fl" style="margin-bottom:14px"><h1>Dividenden ${J}</h1>${bn()}</div>
  <div class="kz"><button data-a="det" data-v="mon|">Im Schnitt pro Monat<b>${eur(g / 12, 0)}</b></button><button data-a="det" data-v="ren|">Rendite auf den heutigen Depotwert<b>${PZ(g / wert)}</b></button><button data-a="det" data-v="vj|">Gegenüber ${J - 1}<b>${hat ? VZ(g / vg - 1) : '–'}</b></button><button data-a="det" data-v="top|">Anteil der größten drei<b>${PZ(drei / G, 0)}</b></button></div><p class="mu" style="margin-top:8px">Tippe auf Zahlen und Balken, um zu sehen, wie sie sich zusammensetzen.</p></section>
  <section><h2>Wie abhängig bist du von einzelnen Werten?</h2><p class="les">Fällt die Dividende von ${esc(top.w.n)} aus, fehlen dir ${eur(top.div, 0)} oder ${PZ(top.div / G, 0)}.</p>
  ${P.map((p) => `<button class="bz" data-a="det" data-v="dw|${esc(p.id)}"><span>${esc(p.w.n)}</span><b>${PZ(p.div / G)}</b><i style="width:${(p.div / G / bm) * 100}%${fb(p.id)}" title="Anteil an der Dividende ${PZ(p.div / G)}"></i><i class="g" style="width:${(p.v / wert / bm) * 100}%" title="Anteil am Depotwert ${PZ(p.v / wert)}"></i></button>`).join('')}
  <div class="leg"><span><i style="background:var(--akz)"></i>Anteil an der Dividende</span><span><i style="background:var(--grau)"></i>Anteil am Depotwert</span></div></section>
  <section><h2>Wie gleichmäßig kommt das Geld?</h2><p class="les">Am meisten kommt im ${M[best]} (${eur(mo[best], 0)}), am wenigsten im ${M[tief]} (${eur(mo[tief], 0)}).</p>
  <div class="ms">${mo
    .map(
      (v, i) =>
        `<button data-a="det" data-v="mo|${i + 1}" aria-label="${M[i]}: ${eur(v, 0)}" title="${M[i]}: ${eur(v, 0)}">${
          MO()
            ? stapel(
                L.filter((z) => +z.pay.slice(5, 7) === i + 1),
                mm,
                180 - 6,
              )
            : `<i style="height:${(v / mm) * 180}px"></i>`
        }</button>`,
    )
    .join(
      '',
    )}<u style="bottom:${(g / 12 / mm) * 180}px"></u></div><div class="mx">${M.map((m) => `<span>${m[0]}</span>`).join('')}</div>
  <div class="leg"><span><i style="height:0;border-radius:0;border-top:2px dashed var(--ann)"></i>Durchschnitt ${eur(g / 12, 0)}</span></div></section>
  <section><h2>Wie läuft das Jahr?</h2><p class="les">Bis Ende ${M[km]}: <b>${eur(k1[km], 0)}</b>${hat ? `, ein Jahr zuvor ${eur(k0[km], 0)}` : ''}. Tippe auf einen Monat.</p>
  <svg class="ku" viewBox="0 0 350 196" role="img" aria-label="Aufgelaufene Dividenden ${J}: ${eur(k1[11], 0)} bis Dezember${hat ? `, Vorjahr ${eur(k0[11], 0)}` : ''}"><path d="M0 170H350" stroke="var(--rand)" stroke-width="1.5"/>${hat ? `<path d="${linie(k0)}" fill="none" stroke="var(--grau)" stroke-width="2" stroke-dasharray="5 4"/>` : ''}<path d="${linie(k1)}" fill="none" stroke="var(--akz)" stroke-width="2.5" stroke-linejoin="round"/><path d="M${X(km)} 12V170" stroke="var(--ann)" stroke-width="1.5"/>${hat ? `<circle cx="${X(km)}" cy="${Yk(k0[km])}" r="4" fill="var(--grau)"/>` : ''}<circle cx="${X(km)}" cy="${Yk(k1[km])}" r="5" fill="var(--akz)" stroke="var(--bg)" stroke-width="2"/>${M.map((m, i) => `<text x="${X(i)}" y="190" text-anchor="middle">${m[0]}</text><rect data-a="km" data-v="${i}" x="${X(i) - 15}" y="0" width="30" height="196" fill="transparent" style="cursor:pointer"/>`).join('')}</svg>
  <div class="leg"><span><i style="background:var(--akz);height:4px"></i>${J}</span>${hat ? `<span><i style="height:0;border-radius:0;border-top:2px dashed var(--grau)"></i>${J - 1}</span>` : ''}</div><button class="b" data-a="det" data-v="bis|${km}" style="margin-top:12px">Bis ${M[km]} aufschlüsseln</button></section>
  <section><h2>Woher kommt das Geld?</h2><div class="jahre" role="group" aria-label="Aufteilung" style="margin-bottom:12px"><button data-a="auf" data-v="b" aria-pressed="${S.auf !== 'w'}">Branche</button><button data-a="auf" data-v="w" aria-pressed="${S.auf === 'w'}">Währung</button></div>
  ${
    MO()
      ? kacheln(
          gruppenK(P, S.auf === 'w' ? 'w' : 'b', 'div', 'dg', (v) => eur(v, 0)),
          300,
        )
      : GR.map(
          ([n, v]) =>
            `<button class="bz" data-a="det" data-v="dg|${esc(n)}"><span>${esc(n)}</span><b>${PZ(v / G, 0)}, ${eur(v, 0)}</b><i style="width:${(v / (GR[0][1] || 1)) * 100}%"></i></button>`,
        ).join('')
  }</section>
  <section><h2>Wer erhöht, wer kürzt?</h2><p class="les">Dividende je Aktie ${wj} gegenüber ${wj - 1}, ohne Währungseffekt: ${auf} höher, ${ab} niedriger, ${W.length - auf - ab} gleich.</p>
  ${W.map((x) => `<button class="dv" data-a="det" data-v="je|${esc(x.id)}"><span>${esc(x.n)}${HIN[x.id + wj] ? `<br><span class="mu">${esc(HIN[x.id + wj])}</span>` : ''}</span><div style="border:0"><i style="left:${(neg / sp) * 100}%;width:1.5px;background:var(--rand);border-radius:0;top:-5px;bottom:-5px"></i><i style="${x.v < 0 ? 'right' : 'left'}:${((x.v < 0 ? po : neg) / sp) * 100}%;width:${(Math.abs(x.v) / sp) * 100}%;background:var(${x.v < 0 ? '--ann' : '--akz'})${fb(x.id)}"></i></div><b>${Math.abs(x.v) < 0.0005 ? '0 %' : VZ(x.v)}</b></button>`).join('')}</section>
  ${K.some((k) => k.an && k.d >= J0 - 1 + '-12') ? '<section class="ganz"><p class="mu">Bei einigen Aktien ist der Kauftag nur angenommen. Vergleiche mit früheren Jahren können deshalb abweichen.</p></section>' : ''}`;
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
      Y = [0, 1, 2, 3, 4].map((i) => J0 + i),
      js = Y.map((y) => T.filter((t) => t.pay.startsWith(y))),
      h = (l) => l.reduce((a, t) => a + t.dps, 0),
      mx = Math.max(0.01, ...js.map(h));
    const vor = js[S.jahr - J0] ? h(js[S.jahr - J0]) : 0;
    return `<section class="ganz ${MO() ? 'kopf' : ''}" style="${fb(id).slice(1)}"><button class="b" data-a="tab" data-v="depot">‹ Depot</button><h1 style="margin-top:14px">${esc(w.n)}</h1>${w.isin ? `<p class="mu">${esc(w.isin)}${w.wkn ? `, WKN ${esc(w.wkn)}` : ''}, ${!(p.s > 0) ? 'verkauft' : js[2].length ? `zahlt ${{ 1: 'einmal', 2: 'zweimal', 4: 'viermal' }[js[2].length] || js[2].length + '-mal'} im Jahr` : 'zahlt keine Dividende'}</p>` : ''}</section>
  ${p.s > 0 ? `<section><div class="kachel"><div>Bestand<b>${de(p.s, p.s % 1 ? 2 : 0)} Stück</b></div><div>Ø Kaufkurs<b>${p.ohne ? 'fehlt' : eur(p.s ? p.o / p.s : 0)}</b></div><div>Rendite auf Kaufpreis ${S.jahr}<b>${p.ohne ? 'offen' : de(((vor * p.s) / p.c) * 100, 1) + ' %'}</b></div><div>Rendite auf Kurs ${S.jahr}<b>${de((vor / w.kurs) * 100, 1)} %</b></div></div></section>` : `<section><p>Du hast alle Aktien verkauft. Was sie dir gebracht haben, steht hier drunter.</p></section>`}
  ${(() => {
    const k = ertrag(id, 'k', A),
      j = ertrag(id, 'j', A);
    return `<section><h2>Total Return</h2><div class="kz"><button data-a="det" data-v="trk|${esc(id)}">Seit Kauf<b>${k ? VZ(k.pz) : 'offen'}</b></button>${p.s > 0 ? `<button data-a="det" data-v="trj|${esc(id)}">Ein Jahr<b>${j ? VZ(j.pz) : 'offen'}</b></button>` : ''}</div>${k ? `<div class="zeile" style="margin-top:12px"><span>${k.kurs < 0 ? 'Kursverlust' : 'Kursgewinn'} seit Kauf</span><span>${VE(k.kurs, 2)}</span></div><div class="zeile"><span>Gezahlte Dividenden</span><span>${VE(k.div, 2)}</span></div><div class="zeile"><b>Zusammen, vor Steuern</b><b>${VE(k.ges, 2)}</b></div>${trHinweis('k', [], id)}` : '<p class="mu" style="margin-top:12px">Für den Wert seit Kauf fehlt der Kaufkurs.</p>'}</section>`;
  })()}
  <section><h2>Dividende je Aktie in €</h2><div class="sb">${js
    .map(
      (l, i) =>
        `<button data-a="det" data-v="wy|${Y[i]}">${de(h(l))}${['est', 'ann', 'paid']
          .map((s) => {
            const q = h(l.filter((t) => status(t) === s));
            return q
              ? `<i class="${MO() ? (s === 'est' ? 'ges' : '') : s}" style="height:${(q / mx) * 170}px${fb(id)}"></i>`
              : '';
          })
          .join('')}</button>`,
    )
    .join(
      '',
    )}</div><div class="sbx">${Y.map((y) => `<span>${y}</span>`).join('')}</div>${legende()}</div>${w.info ? `<p class="mu" style="margin-top:12px">${esc(w.info)}</p>` : ''}</section>
  ${WERTE[id]?.gtext ? `<section>${ueb(WERTE[id])}</section>` : ''}
  <section><h2>Käufe und Verkäufe</h2>${((l) =>
    l.length > 4
      ? `<details><summary style="min-height:44px;padding:10px 0;font-weight:700;border-top:1px solid var(--ln)">${l.length} Einträge ansehen</summary>${l.join('')}</details>`
      : l.join(''))(
    K.filter((k) => k.w === id)
      .sort((a, b) => b.d.localeCompare(a.d))
      .map(
        (k) =>
          `<button class="zeile" data-a="edit" data-v="${esc(k.id)}"><span>${dat(k.d, 1)}${k.an ? ' (angenommen)' : ''}<br><span class="mu">${k.art === 'v' ? 'Verkauf, ' : ''}${de(k.s, k.s % 1 ? 2 : 0)} Stück${k.k > 0 ? ' zu ' + eur(k.k, k.k < 10 ? 3 : 2) : ', Kaufkurs fehlt'}</span></span><b>Ändern</b></button>`,
      ),
  )}</section>
  <section><h2>Alle Zahlungen</h2>${Y.slice()
    .reverse()
    .map(
      (y) =>
        `<details ${y === S.jahr ? 'open' : ''}><summary style="min-height:44px;padding:10px 0;font-weight:700;border-top:1px solid var(--ln)">${y}: ${eur(sum(Z.filter((z) => z.pay.startsWith(y))))}</summary>${T.filter(
          (t) => t.pay.startsWith(y),
        )
          .map((t) => {
            const z = Z.find((q) => q.pay === t.pay);
            return `<div class="zeile"><span>${dat(t.pay)}, ${WORT[status(t)]}<br><span class="mu">${t.p ? de(t.p, +(t.p * 100).toFixed(4) % 1 && t.u !== 'Pence' ? 4 : 2) + ' ' + t.u + ', ' : ''}Ex-Tag ${dat(t.ex)}</span></span><b>${z ? eur(z.v) : 'nicht im Depot'}</b></div>`;
          })
          .join('')}</details>`,
    )
    .join('')}</section>`;
  },
};
const ueb = (w) =>
  `<div class="warn"><b>${esc(w.n)} könnte übernommen werden.</b><span>${esc(w.gtext)}${w.gebot ? ` Das wären rund ${eur(w.gebot)} je Aktie.` : ''}</span>${w.ab ? `<label class="sch"><input type="checkbox" id="uebs" ${E.ueb ? 'checked' : ''}>Mit Übernahme rechnen</label>` : ''}</div>`;

function zeig() {
  document.documentElement.classList.toggle('mosaik', MO());
  if (MO()) farben();
  const A = alle();
  $('#m').innerHTML =
    (NEU
      ? `<section class="ganz fl"><span>Version ${esc(NEU)} der App ist da.</span><button class="b v" data-a="app">Aktualisieren</button></section>`
      : '') +
    (meldung ? `<p class="mu ganz" role="status">${esc(meldung)}</p>` : '') +
    (!DATEN && !TOKEN ? erst : ids().length ? ((MO() && VM[S.tab]) || V[S.tab])(A) : leer) +
    (DATEN && fehlt()
      ? `<p class="mu ganz">${fehlt()} deiner Werte stehen nicht in der Tabelle „Aktien“ und fehlen hier.</p>`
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
        `<button data-a="tab" data-v="${k}" ${k === S.tab || (k === 'depot' && S.tab === 'wert') ? 'aria-current="page"' : ''}>${n}</button>`,
    )
    .join('');
  document.documentElement.classList.toggle('hell', E.modus === 'hell');
  document.documentElement.classList.toggle('dunkel', E.modus === 'dunkel');
  $('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}
