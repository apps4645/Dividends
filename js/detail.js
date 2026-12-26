'use strict';
// Detailfenster zu Balken, Säulen und Kennzahlen.

// ---- Detailfenster zu den Diagrammen ----
let WEG = [];
function detail(v, zurueck) {
  if (!zurueck) WEG.push(v);
  const i = v.indexOf('|'),
    art = v.slice(0, i),
    x = v.slice(i + 1),
    J = S.jahr,
    A = alle(),
    L = A.filter((z) => z.pay.startsWith(J)),
    VJ = A.filter((z) => z.pay.startsWith(J - 1)),
    g = sum(L),
    bn = S.netto ? 'netto' : 'brutto',
    nj = naechstesJahr();
  const P = ids().map((id) => {
      const p = pos(id);
      return {
        id,
        ...p,
        div: sum(L.filter((z) => z.id === id)),
        dn: termine(id)
          .filter((t) => t.pay.startsWith(nj))
          .reduce((a, t) => a + t.dps, 0),
      };
    }),
    V0 = sum(P, 'v') || 1,
    p = P.find((q) => q.id === x);
  // Balkenliste: [Name, Zusatz, Betrag, Wert, Ziel]
  const balken = (l, f = (b) => eur(b)) => {
    const m = Math.max(0.0001, ...l.map((q) => Math.abs(q[2])));
    return `<div>${l.map(([n, z, b, fid, ziel]) => `<button class="bz" ${ziel || ''}><span>${esc(n)}${z ? `<small>${z}</small>` : ''}</span><b>${f(b)}</b><i style="width:${(Math.abs(b) / m) * 100}%${fid ? fb(fid) : ''}${b < 0 ? ';background:var(--ann)' : ''}"></i></button>`).join('') || '<p class="mu">Hier gibt es keine Zahlungen.</p>'}</div>`;
  };
  const zu = (id) => `data-a="wert" data-v="${esc(id)}"`,
    zeilen = (l) =>
      `<div>${l
        .filter(Boolean)
        .map(([n, b, f]) => `<div class="zeile"><span>${n}</span><${f ? 'b' : 'span'}>${b}</${f ? 'b' : 'span'}></div>`)
        .join('')}</div>`;
  const zahl = (l) =>
    `<div>${l.map((z) => `<div class="zeile"><span>${pkt(z.id)}${esc(holeWert(z.id).n)}<br><span class="mu">${dat(z.pay, 1)}, ${WORT[z.st]}<br>${de(z.s_, z.s_ % 1 ? 2 : 0)} × ${de(z.dps, 3)} €</span></span><b>${eur(z.v)}</b></div>`).join('') || '<p class="mu">Hier gibt es keine Zahlungen.</p>'}</div>`;
  const jeW = (l, ges) =>
    P.map((q) => {
      const b = sum(l.filter((z) => z.id === q.id));
      return [q.w.n, PZ(b / (ges || 1)) + ' davon', b, q.id, zu(q.id)];
    })
      .filter((q) => q[2] > 0)
      .sort((a, b) => b[2] - a[2]);
  let t = '',
    k = '',
    u = '',
    h = '',
    fuss = '';
  if (art === 'dg' || art === 'pg') {
    const d = art === 'dg',
      f = d ? 'div' : 'v',
      l = P.filter((q) => gruppe(q.w, (d ? S.auf === 'w' : S.dauf === 'w') ? 'w' : 'b') === x && q[f] > 0).sort(
        (a, b) => b[f] - a[f],
      ),
      s = sum(l, f);
    t = esc(x);
    k = eur(s);
    u = `${PZ(s / (d ? g || 1 : V0))} ${d ? `deiner Dividenden ${J}, ${bn}` : 'deines Depotwerts'}. ${l.length === 1 ? 'Dahinter steht eine Aktie' : 'Dahinter stehen ' + l.length + ' Aktien'}.`;
    h = balken(
      l.map((q) => [
        q.w.n,
        `${PZ(q[f] / (s || 1))} davon${d ? '' : `<br>${stk(q)} × ${eur(q.w.kurs)}`}`,
        q[f],
        q.id,
        zu(q.id),
      ]),
    );
  } else if (art === 'dw' && p) {
    t = esc(p.w.n);
    k = eur(p.div);
    u = `Dividende ${J}, ${bn}`;
    h =
      zeilen([
        ['Anteil an allen Dividenden', PZ(p.div / (g || 1)), 1],
        ['Depotwert', eur(p.v)],
        ['Anteil am Depotwert', PZ(p.v / V0)],
      ]) +
      '<h2 style="margin:0">Zahlungen</h2>' +
      zahl(L.filter((z) => z.id === x));
    fuss = x;
  } else if (art === 'pw' && p) {
    t = esc(p.w.n);
    k = eur(p.v);
    u = `${PZ(p.v / V0)} deines Depotwerts`;
    const w = p.w,
      fx = FX[w.u] || 1;
    h = zeilen([
      ['Bestand', stk(p)],
      ['Kurs je Aktie', eur(w.kurs)],
      w.u && w.u !== '€' && ['an der Börse', `${de(w.kurs / fx)} ${w.u}`],
      ['Wert', eur(p.v), 1],
      w.alt && ['Kursänderung in einem Jahr', `${VE(p.s * (w.kurs - w.alt))} (${VZ(w.kurs / w.alt - 1)})`],
      [`Dividende ${nj}, brutto`, eur(p.s * p.dn)],
      ['Kaufpreis mit Gebühren', p.ohne ? 'fehlt noch' : eur(p.c)],
      !p.ohne && ['Gewinn oder Verlust', VE(p.v - p.c, 2), 1],
    ]);
    fuss = x;
  } else if (art === 'mo') {
    const l = L.filter((z) => +z.pay.slice(5, 7) === +x),
      s = sum(l),
      d = s - g / 12;
    t = `${M[x - 1]} ${J}`;
    k = eur(s);
    u = `${bn}, ${eur(Math.abs(d), 0)} ${d >= 0 ? 'über' : 'unter'} dem Monatsschnitt von ${eur(g / 12, 0)}`;
    const ex = A.filter((z) => z.ex.startsWith(`${J}-${String(+x).padStart(2, '0')}`));
    h =
      zahl(l) +
      (ex.length
        ? `<h2 style="margin:0">Ex-Tage im ${M[x - 1]}</h2><div>${ex.map((z) => `<div class="zeile"><span>${pkt(z.id)}${esc(holeWert(z.id).n)}<br><span class="mu">Zahlung am ${dat(z.pay, 1)}</span></span><span>${dat(z.ex)}</span></div>`).join('')}</div><p class="mu">Wer am Tag vor dem Ex-Tag Aktien besitzt, bekommt die Dividende.</p>`
        : '');
    if (S.tab !== 'kalender') fuss = `<button class="b" data-a="monat" data-v="${+x}">Im Kalender öffnen</button>`;
  } else if (art === 'bis') {
    const f = (l) => l.filter((z) => +z.pay.slice(5, 7) <= +x + 1),
      l = f(L),
      s = sum(l),
      v0 = sum(f(VJ));
    t = `Januar bis ${M[+x]} ${J}`;
    k = eur(s);
    u = bn + (J > J0 ? `, ein Jahr zuvor waren es ${eur(v0, 0)}` : '');
    h = balken(jeW(l, s));
  } else if (art === 'yr') {
    const l = A.filter((z) => z.pay.startsWith(x)),
      s = sum(l),
      q = (c) => sum(l.filter((z) => z.st === c));
    t = `Dividenden ${x}`;
    k = eur(s);
    u = bn;
    h = zeilen(['paid', 'ann', 'est'].filter((c) => q(c)).map((c) => [WORT[c], eur(q(c))])) + balken(jeW(l, s));
  } else if (art === 'wy') {
    const w = holeWert(S.wert),
      T = termine(S.wert).filter((q) => q.pay.startsWith(x)),
      l = A.filter((z) => z.id === S.wert && z.pay.startsWith(x));
    t = `${esc(w.n)} ${x}`;
    k = eur(sum(l));
    u = `Deine Dividende, ${bn}. Je Aktie sind es ${eur(
      T.reduce((a, q) => a + q.dps, 0),
      3,
    )} brutto.`;
    h = zahl(l);
  } else if (art === 'je' && p) {
    const wj = Math.max(J, J0 + 1),
      T = (j) => termine(x).filter((q) => q.pay.startsWith(j)),
      o = (l) => l.reduce((a, q) => a + (q.p ?? q.dps), 0),
      e = (l) => l.reduce((a, q) => a + q.dps, 0),
      a = T(wj - 1),
      b = T(wj);
    const ein = DIVW(x),
      v = o(a) ? o(b) / o(a) - 1 : 0;
    t = esc(p.w.n);
    k = Math.abs(v) < 0.0005 ? 'unverändert' : VZ(v);
    u = `Dividende je Aktie ${wj} gegenüber ${wj - 1}${HIN[x + wj] ? ' (' + esc(HIN[x + wj]) + ')' : ''}`;
    h =
      zeilen([[`Für deine ${stk(p)}, brutto`, VE(p.s * (e(b) - e(a))) + ' im Jahr', 1]]) +
      [
        [wj, b],
        [wj - 1, a],
      ]
        .map(
          ([j, l]) =>
            `<div><h2 style="margin:0">${j}: ${de(o(l), 3)} ${ein}</h2>${l.map((q) => `<div class="zeile"><span>${dat(q.pay)}, ${WORT[status(q)]}</span><span>${de(q.p ?? q.dps, 3)} ${ein}</span></div>`).join('')}</div>`,
        )
        .join('');
    fuss = x;
  } else if (['trk', 'trj', 'trv', 'trg'].includes(art)) {
    const j = art === 'trj',
      ve = art === 'trv',
      e = x ? ertrag(x, j ? 'j' : 'k') : ertraege({ trj: 'j', trv: 'v', trg: 'g' }[art] || 'k');
    const pa = !e || j ? null : x ? proJahr([x]) : e.pa;
    if (!e || e.pz == null) {
      t = p ? esc(p.w.n) : ve ? 'Verkaufte Aktien' : art === 'trg' ? 'Gesamtrendite' : 'Total Return';
      k = 'offen';
      u = `Es fehlt noch der ${j ? 'Vorjahreskurs' : 'Kaufkurs'}.`;
    } else {
      t = p ? esc(p.w.n) : ve ? 'Verkaufte Aktien' : art === 'trg' ? 'Gesamtrendite' : 'Total Return';
      k = VZ(e.pz);
      u = `Total Return ${j ? 'in einem Jahr' : 'seit Kauf'}, Dividenden ${bn}`;
      h =
        zeilen([
          [j ? 'Wert vor einem Jahr' : 'Kaufpreis mit Gebühren', eur(e.ein)],
          e.v > 0 && ['Wert heute', eur(e.v)],
          e.erloes > 0 && ['Erlös aus Verkäufen', eur(e.erloes)],
          [
            `${e.kurs < 0 ? 'Kursverlust' : 'Kursgewinn'}<br><span class="mu">${VZ(e.kurs / e.ein)}</span>`,
            VE(e.kurs, 2),
          ],
          [
            `${j ? 'Dividenden, 12 Monate,' : 'Gezahlte Dividenden'} ${bn}<br><span class="mu">${VZ(e.div / e.ein)}</span>`,
            VE(e.div, 2),
          ],
          Math.abs(e.st) >= 0.005 && [
            e.st < 0 ? 'Steuererstattung aus Verkäufen' : 'Steuern auf Verkäufe',
            VE(-e.st, 2),
          ],
          ['Zusammen', VE(e.ges, 2), 1],
          !j && pa != null && ['Pro Jahr', VZ(pa)],
        ]) +
        (x
          ? ''
          : '<h2 style="margin:0">Beitrag der Aktien</h2>' +
            balken(
              e.l.map((q) => [q.w.n, VZ(q.pz), q.ges, q.id, `data-a="det" data-v="${j ? 'trj' : 'trk'}|${esc(q.id)}"`]),
              (b) => VE(b),
            )) +
        trHinweis(j ? 'j' : 'k', e.ohne || [], x);
    }
    fuss = x;
  } else if (art === 'trp') {
    const e = ertraege('g'),
      l = e.l.map((q) => q.id);
    t = 'Rendite pro Jahr';
    k = e.pa == null ? '–' : VZ(e.pa);
    u = `Im Schnitt seit ${dat(ersterKauf(l), 1)}, Dividenden ${bn}`;
    h =
      '<p>So viel Zinsen pro Jahr hätte ein Konto zahlen müssen, damit du mit denselben Ein- und Auszahlungen heute genauso viel hättest. Geld, das erst kurz investiert ist, zählt dabei weniger.</p>' +
      '<h2 style="margin:0">Je Aktie</h2>' +
      balken(
        e.l
          .map((q) => [
            q.w.n,
            q.v > 0 ? '' : 'verkauft',
            proJahr([q.id]),
            q.id,
            `data-a="det" data-v="trk|${esc(q.id)}"`,
          ])
          .filter((q) => q[2] != null)
          .sort((a, b) => b[2] - a[2]),
        (b) => VZ(b),
      ) +
      trHinweis('k', e.ohne);
  } else if (['kgv', 'renk', 'aus', 'ver'].includes(art)) {
    const D0 = P.filter((q) => q.s > 0),
      mit = D0.filter((q) => (art === 'renk' ? 1 : art === 'ver' ? q.w.alt : q.w.gw)),
      W = sum(mit, 'v'),
      G = mit.reduce((a, q) => a + q.s * (q.w.gw || 0), 0),
      D = mit.reduce((a, q) => a + q.s * q.dn, 0),
      O = mit.reduce((a, q) => a + q.s * (q.w.alt || 0), 0);
    const N = {
      kgv: 'KGV',
      renk: `Dividendenrendite ${nj}`,
      aus: 'Ausschüttungsquote',
      ver: 'Kursänderung in einem Jahr',
    }[art];
    if (p) {
      const w = p.w,
        ga = esc(w.art || 'Gewinn');
      t = esc(w.n);
      k = {
        kgv: () => de(w.kurs / w.gw, 1),
        renk: () => PZ(p.dn / w.kurs),
        aus: () => PZ(p.dn / w.gw, 0),
        ver: () => VZ(w.kurs / w.alt - 1),
      }[art]();
      u = N;
      h = zeilen(
        {
          kgv: [
            ['Kurs je Aktie', eur(w.kurs)],
            [`geteilt durch ${ga} je Aktie, erwartet`, eur(w.gw)],
            ['Wert deiner Aktien', eur(p.v)],
            [`${ga}, der auf dich entfällt`, eur(p.s * w.gw), 1],
          ],
          renk: [
            [`Dividende je Aktie ${nj}`, eur(p.dn, 3)],
            ['geteilt durch Kurs je Aktie', eur(w.kurs)],
            ['Deine Dividende, brutto', eur(p.s * p.dn), 1],
          ],
          aus: [
            [`Dividende je Aktie ${nj}`, eur(p.dn, 3)],
            [`geteilt durch ${ga} je Aktie, erwartet`, eur(w.gw)],
            ['Deine Dividende, brutto', eur(p.s * p.dn), 1],
            [`${ga}, der auf dich entfällt`, eur(p.s * w.gw)],
          ],
          ver: [
            ['Kurs vor einem Jahr', eur(w.alt)],
            ['Kurs heute', eur(w.kurs)],
            ['Unterschied je Aktie', VE(w.kurs - w.alt, 2)],
            [`Für deine ${stk(p)}`, VE(p.s * (w.kurs - w.alt)), 1],
          ],
        }[art],
      );
      fuss = x;
    } else {
      t = N;
      u =
        mit.length < D0.length
          ? `Dein Depot, gerechnet mit ${mit.length} von ${D0.length} Aktien`
          : 'Dein ganzes Depot';
      k = {
        kgv: () => (G ? de(W / G, 1) : '–'),
        renk: () => PZ(D / (W || 1)),
        aus: () => (G ? PZ(D / G, 0) : '–'),
        ver: () => (O ? VZ(W / O - 1) : '–'),
      }[art]();
      h =
        zeilen(
          {
            kgv: [
              ['Wert der Aktien', eur(W, 0)],
              ['geteilt durch erwarteten Gewinn', eur(G, 0)],
            ],
            renk: [
              [`Dividenden ${nj}, brutto`, eur(D, 0)],
              ['geteilt durch Depotwert', eur(W, 0)],
            ],
            aus: [
              [`Dividenden ${nj}, brutto`, eur(D, 0)],
              ['geteilt durch erwarteten Gewinn', eur(G, 0)],
            ],
            ver: [
              ['Wert vor einem Jahr', eur(O, 0)],
              ['Wert heute', eur(W, 0)],
              ['Unterschied', VE(W - O), 1],
            ],
          }[art],
        ) +
        `<h2 style="margin:0">${{ kgv: 'Erwarteter Gewinn je Aktie im Depot', renk: 'Dividenden', aus: 'Dividenden', ver: 'Beitrag der Aktien' }[art]}</h2>` +
        balken(
          mit
            .map((q) => {
              const b = { kgv: q.s * q.w.gw, renk: q.s * q.dn, aus: q.s * q.dn, ver: q.s * (q.w.kurs - q.w.alt) }[art];
              return [q.w.n, '', b, q.id, `data-a="det" data-v="${art}|${esc(q.id)}"`];
            })
            .sort((a, b) => b[2] - a[2]),
          (b) => (art === 'ver' ? VE(b) : eur(b, 0)),
        );
    }
  } else if (art === 'mon') {
    t = 'Im Schnitt pro Monat';
    k = eur(g / 12);
    u = `${eur(g)} im Jahr ${J}, ${bn}, geteilt durch 12`;
    h = balken(
      M.map((m, q) => [
        m,
        '',
        sum(L.filter((z) => +z.pay.slice(5, 7) === q + 1)),
        0,
        `data-a="det" data-v="mo|${q + 1}"`,
      ]),
    );
  } else if (art === 'ren') {
    t = 'Dividendenrendite auf den Depotwert';
    k = PZ(g / V0);
    u = `Dividenden ${J}, ${bn}`;
    h =
      zeilen([
        [`Dividenden ${J}`, eur(g)],
        ['geteilt durch Depotwert', eur(V0)],
      ]) +
      '<h2 style="margin:0">Dividendenrendite je Aktie</h2>' +
      balken(
        P.filter((q) => q.v > 0)
          .map((q) => [
            q.w.n,
            `${eur(q.div, 0)} von ${eur(q.v, 0)}`,
            q.div / q.v,
            q.id,
            `data-a="det" data-v="dw|${esc(q.id)}"`,
          ])
          .sort((a, b) => b[2] - a[2]),
        (b) => PZ(b),
      );
  } else if (art === 'vj') {
    const v0 = sum(VJ);
    t = `${J} gegenüber ${J - 1}`;
    if (J > J0 && v0) {
      k = VE(g - v0);
      u = `${VZ(g / v0 - 1)}, ${bn}`;
      h =
        zeilen([
          [J, eur(g)],
          [J - 1, eur(v0)],
        ]) +
        '<h2 style="margin:0">Beitrag der Aktien</h2>' +
        balken(
          P.map((q) => [
            q.w.n,
            '',
            q.div - sum(VJ.filter((z) => z.id === q.id)),
            q.id,
            `data-a="det" data-v="je|${esc(q.id)}"`,
          ]).sort((a, b) => b[2] - a[2]),
          (b) => VE(b),
        );
    } else {
      k = '–';
      u = 'Für das Vorjahr gibt es keine Daten.';
    }
  } else if (art === 'top') {
    const l = [...P].sort((a, b) => b.div - a.div),
      d = l.slice(0, 3),
      s = sum(d, 'div');
    t = 'Die größten drei';
    k = PZ(s / (g || 1), 0);
    u = `${eur(s)} von ${eur(g)} im Jahr ${J}, ${bn}`;
    h =
      balken([...d.map((q) => [q.w.n, PZ(q.div / (g || 1)), q.div, q.id, `data-a="det" data-v="dw|${esc(q.id)}"`])]) +
      (l.length > 3 ? zeilen([[`Die übrigen ${l.length - 3}`, eur(g - s)]]) : '');
  }
  if (!t) return;
  if (fuss && fuss === x) fuss = `<button class="b" ${zu(x)}>Aktie öffnen</button>`;
  $('#d').innerHTML =
    `<div class="det"><div><h1 id="dt" tabindex="-1" style="outline:none">${p ? pkt(p.id) : ''}${t}</h1><div class="gross" style="font-size:36px;margin-top:4px">${k}</div><p class="mu">${u}</p></div>${h}<div class="fuss">${fuss}${WEG.length > 1 ? '<button class="b" data-a="dzur">Zurück</button>' : ''}<button class="b v" data-a="zu">Schließen</button></div></div>`;
  if (!$('#d').open) $('#d').showModal();
  $('#d').scrollTop = 0;
  $('#dt').focus({ preventScroll: true });
}
// Währung, in der die Aktie ihre Dividende zahlt
const DIVW = (id) => {
  const w = holeWert(id);
  return w?.z?.at(-1)?.[4] || w?.u || '€';
};
