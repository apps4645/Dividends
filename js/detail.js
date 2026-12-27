'use strict';
// Detailfenster zu Balken, Säulen und Kennzahlen: Rahmen und alles rund um Dividenden. Fenster zum Depot stehen in detail-depot.js.

// Verlauf der geöffneten Fenster für „Zurück“
let WEG = [];

// ---- Bausteine ----
const zuWert = (id) => `data-a="wert" data-v="${esc(id)}"`,
  zuFenster = (art, x = '') => `data-a="det" data-v="${art}|${esc(x)}"`;
const zwischen = (text) => `<h2 style="margin:0">${text}</h2>`;
// Zeilen [Name, Betrag, fett]
const zeilen = (l) =>
  `<div>${l
    .filter(Boolean)
    .map(([n, b, f]) => `<div class="zeile"><span>${n}</span><${f ? 'b' : 'span'}>${b}</${f ? 'b' : 'span'}></div>`)
    .join('')}</div>`;
// Balkenliste { n Name, z Zusatz, v Zahl, id Aktie für die Farbe oder c Farbe, ziel Klickziel }. mx ist der Betrag, der die ganze Breite füllt.
function balken(l, f = (v) => eur(v), mx = 0) {
  if (!l.length) return '<p class="mu">Hier gibt es keine Zahlungen.</p>';
  const m = Math.max(0.0001, mx, ...l.map((q) => Math.abs(q.v)));
  return `<div>${l
    .map(
      (q) =>
        `<button class="bz" ${q.ziel}><span>${esc(q.n)}${q.z ? `<small>${q.z}</small>` : ''}</span><b>${f(q.v)}</b><i style="width:${(Math.abs(q.v) / m) * 100}%${q.id ? fb(q.id) : q.c ? `;background-color:${q.c}` : ''}${q.v < 0 ? ';background:var(--ann)' : ''}"></i></button>`,
    )
    .join('')}</div>`;
}
const zahlungen = (l) =>
  l.length
    ? `<div>${l.map((z) => `<div class="zeile"><span>${pkt(z.id)}${esc(holeWert(z.id).n)}<br><span class="mu">${dat(z.pay, 1)}, ${WORT[z.st]}<br>${malText(z)}</span></span><b>${eur(z.v)}</b></div>`).join('')}</div>`
    : '<p class="mu">Hier gibt es keine Zahlungen.</p>';
// Balken: welche Aktie wie viel zu diesen Zahlungen beiträgt
const beitraege = (l) => {
  const ges = sum(l) || 1;
  return balken(
    ids()
      .map((id) => ({ id, n: holeWert(id).n, v: sum(l.filter((z) => z.id === id)), ziel: zuWert(id) }))
      .filter((q) => q.v > 0)
      .sort((a, b) => b.v - a.v)
      .map((q) => ({ ...q, z: PZ(q.v / ges) + ' davon' })),
  );
};
// Balken: gezahlte Dividenden je Jahr
const jeJahr = (l) =>
  balken(
    JAHRE()
      .map((y) => ({ n: String(y), v: sum(imJahr(l, y)), ziel: zuFenster('yr', y) }))
      .filter((q) => q.v > 0)
      .reverse(),
  );
// Währung, in der die Aktie ihre Dividende zahlt
const zahltIn = (w) => w.z?.at(-1)?.[4] || w.u || '€';

// ---- Fenster ----
// Jedes bekommt x (Aktie, Monat, Jahr oder Gruppe) und c (Stand aus detail()) und gibt zurück:
// titel, wert (große Zahl), unter (Zeile darunter), inhalt, dazu wahlweise fuss (Knopf) oder aktie (Knopf „Aktie öffnen“)
const FENSTER = {
  // Firmenprofil hinter dem i-Knopf der Aktienseite, die Texte kommen aus Airtable
  firma(x) {
    const w = WERTE[x],
      p = w.profil,
      etf = w.b === 'ETF',
      mx = Math.max(0.001, ...p.anteile.map((q) => q.v)),
      absatz = (l) => l.map((t) => `<p>${esc(t)}</p>`).join(''),
      teil = (titel, inhalt) => (inhalt ? `<div class="text">${zwischen(titel)}${inhalt}</div>` : ''),
      anteil = (q) =>
        `<div class="bz"><span>${esc(q.n)}</span><b>${PZ(q.v)}</b><i style="width:${(q.v / mx) * 100}%${fb(x)}"></i></div>`;
    return {
      titel: esc(w.n),
      unter: etf ? 'Fonds' : esc(w.b),
      inhalt: [
        teil(etf ? 'Was ist das?' : 'Was macht die Firma?', absatz(p.was)),
        teil(etf ? 'Wie verdienst du daran?' : 'Womit verdient sie Geld?', absatz(p.modell)),
        teil(etf ? 'Was steckt drin?' : 'Woher kommt wie viel?', absatz(p.text) + p.anteile.map(anteil).join('')),
        teil('Worauf kommt es an?', absatz(p.lage)),
        teil('Wie groß?', absatz(p.groesse)),
        p.quelle && `<a href="${esc(p.quelle)}" target="_blank" rel="noopener noreferrer">Quelle der Zahlen</a>`,
      ]
        .filter(Boolean)
        .join(''),
    };
  },
  // Anteil einer Branche oder Währung an den Dividenden
  dg: (x, c) => gruppenFenster(x, S.auf === 'w' ? { ...c, P: nachZahlwaehrung(c.P, c.L) } : c, S.auf, 'div'),
  // Dividenden einer Aktie im Jahr
  dw: (x, { J, L, g, E0, p }) => ({
    titel: esc(p.w.n),
    wert: eur(p.div),
    unter: `Dividende ${J}, ${bnWort()}`,
    inhalt:
      zeilen([
        ['Anteil an allen Dividenden', PZ(p.div / (g || 1)), 1],
        [wertJahr() < DIESES ? `Wert Ende ${J}` : 'Wert heute', eur(p.ende)],
        [`Anteil am ${depotwertWort()}`, PZ(p.ende / E0)],
      ]) +
      zwischen('Zahlungen') +
      zahlungen(L.filter((z) => z.id === x)),
    aktie: x,
  }),
  // ein Monat
  mo(x, { J, A, L, g }) {
    const l = imMonat(L, +x),
      s = sum(l),
      d = s - g / 12,
      ex = A.filter((z) => z.ex.startsWith(`${J}-${String(+x).padStart(2, '0')}`));
    return {
      titel: `${M[x - 1]} ${J}`,
      wert: eur(s),
      unter: `${bnWort()}, ${eur(Math.abs(d), 0)} ${d >= 0 ? 'über' : 'unter'} dem Monatsschnitt von ${eur(g / 12, 0)}`,
      inhalt:
        zahlungen(l) +
        (ex.length
          ? `${zwischen(`Ex-Tage im ${M[x - 1]}`)}<div>${ex.map((z) => `<div class="zeile"><span>${pkt(z.id)}${esc(holeWert(z.id).n)}<br><span class="mu">Zahlung am ${dat(z.pay, 1)}</span></span><span>${dat(z.ex)}</span></div>`).join('')}</div><p class="mu">Wer am Tag vor dem Ex-Tag Aktien besitzt, bekommt die Dividende.</p>`
          : ''),
      fuss: S.tab === 'kalender' ? '' : `<button class="b" data-a="monat" data-v="${+x}">Im Kalender öffnen</button>`,
    };
  },
  // Januar bis zu einem Monat (0 = Januar)
  bis(x, { J, L, VJ }) {
    const bis = (l) => l.filter((z) => +z.pay.slice(5, 7) <= +x + 1),
      l = bis(L);
    return {
      titel: `Januar bis ${M[+x]} ${J}`,
      wert: eur(sum(l)),
      unter: bnWort() + (J > J0 ? `, ein Jahr zuvor waren es ${eur(sum(bis(VJ)), 0)}` : ''),
      inhalt: beitraege(l),
    };
  },
  // ein Jahr
  yr(x, { A }) {
    const l = imJahr(A, x),
      summe = (st) => sum(l.filter((z) => z.st === st));
    return {
      titel: `Dividenden ${x}`,
      wert: eur(sum(l)),
      unter: bnWort(),
      inhalt: zeilen(['paid', 'ann', 'est'].filter(summe).map((st) => [WORT[st], eur(summe(st))])) + beitraege(l),
    };
  },
  // die kleinen Kacheln hinter „Weitere“
  rest(x) {
    const r = RESTE[x];
    return {
      titel: r.n,
      wert: r.f(r.v),
      unter: 'Zusammen, weil die Flächen einzeln zu klein wären',
      inhalt: balken(
        r.klein.map((q) => ({ n: q.n, v: q.v, c: q.c, ziel: q.z })),
        r.f,
      ),
    };
  },
  // alle Jahre seit dem ersten Kauf
  yrs: (x, { L, g }) => ({
    titel: 'Dividenden gesamt',
    wert: eur(g),
    unter: bnWort(),
    inhalt: jeJahr(L),
  }),
  // ein Jahr der gerade geöffneten Aktie
  wy(x, { A }) {
    const l = imJahr(A, x).filter((z) => z.id === S.wert),
      je = dpsJahr(S.wert, x);
    // noch nie gekauft: nur die Dividende je Aktie
    if (!imBuch(S.wert)) {
      const Z = imJahr(merkZahlungen(S.wert), x);
      return {
        titel: `${esc(holeWert(S.wert).n)} ${x}`,
        wert: eur(sum(Z), 3),
        unter: `Dividende je Aktie, ${bnWort()}. ${merkSteuer()}`,
        inhalt: zeilen(Z.map((t) => [`${dat(t.pay)}, ${WORT[status(t)]}`, eur(t.v, 3)])),
      };
    }
    return {
      titel: `${esc(holeWert(S.wert).n)} ${x}`,
      wert: eur(sum(l)),
      unter: `Deine Dividende, ${bnWort()}. Je Aktie sind es ${eur(je, 3)} brutto.`,
      inhalt: zahlungen(l),
    };
  },
  // Dividende je Aktie gegenüber dem Vorjahr
  je(x, { J, p }) {
    const wj = Math.max(J, J0 + 1),
      [neu, alt] = [wj, wj - 1].map((j) => imJahr(termine(x), j)),
      einheit = zahltIn(p.w),
      orig = (l) => l.reduce((a, q) => a + (q.p ?? q.dps), 0),
      euro = (l) => l.reduce((a, q) => a + q.dps, 0),
      v = orig(alt) ? orig(neu) / orig(alt) - 1 : 0,
      liste = (j, l) =>
        `<div>${zwischen(`${j}: ${de(orig(l), 3)} ${einheit}`)}${l.map((q) => `<div class="zeile"><span>${dat(q.pay)}, ${WORT[status(q)]}</span><span>${de(q.p ?? q.dps, 3)} ${einheit}</span></div>`).join('')}</div>`;
    return {
      titel: esc(p.w.n),
      wert: !gehalten(x, wj)
        ? 'verkauft'
        : !jahrKomplett(x, wj - 1)
          ? 'offen'
          : Math.abs(v) < 0.0005
            ? 'unverändert'
            : VZ(v),
      unter: `Dividende je Aktie ${wj} gegenüber ${wj - 1}${HIN[x + wj] ? ' (' + esc(HIN[x + wj]) + ')' : ''}`,
      inhalt:
        (gehalten(x, wj)
          ? zeilen([[`Für deine ${stk(p)}, brutto`, VE(p.s * (euro(neu) - euro(alt))) + ' im Jahr', 1]])
          : '<p>Du hast alle Aktien verkauft. Spätere Dividenden sind deshalb nicht eingetragen.</p>') +
        liste(wj, neu) +
        liste(wj - 1, alt),
      aktie: x,
    };
  },
  // Schnitt pro Monat
  mon: (x, { J, L, g }) => ({
    titel: 'Im Schnitt pro Monat',
    wert: eur(g / (gesamt() ? monate() : 12)),
    unter: gesamt()
      ? `${eur(g)} seit dem ersten Kauf, ${bnWort()}, geteilt durch ${de(monate(), 0)} Monate`
      : `${eur(g)} im Jahr ${J}, ${bnWort()}, geteilt durch 12`,
    inhalt: gesamt()
      ? jeJahr(L)
      : balken(M.map((n, i) => ({ n, v: sum(imMonat(L, i + 1)), ziel: zuFenster('mo', i + 1) }))),
  }),
  // Dividendenrendite auf den Depotwert
  ren(x, { J, g, P, E0 }) {
    // nur Aktien, die am Ende noch da waren, sonst passen Dividenden und Depotwert nicht zusammen
    const da = sum(
        P.filter((q) => q.ende > 0),
        'div',
      ),
      // Wert im Jahresschnitt: was im Jahr gekauft oder verkauft wurde, zählt nur für seine Tage im Depot
      schnitt = sum(P, 'endeZ') || 1,
      teil = Math.abs(schnitt - E0) >= kleinst();
    return {
      titel: `Dividendenrendite auf ${depotwertWort()}`,
      wert: kursLuecke(ids().map((id) => posEnde(id, wertJahr()))) ? 'offen' : PZ(da / schnitt),
      unter: `Dividenden ${J}, ${bnWort()}`,
      inhalt:
        zeilen([
          [`Dividenden ${J}`, eur(g)],
          g - da >= 0.005 && ['davon aus verkauften Aktien', VE(da - g, 2)],
          [teil ? depotwertWort() : `geteilt durch ${depotwertWort()}`, eur(E0)],
          teil && [`Käufe und Verkäufe ${J} zählen nur für ihre Tage im Depot`, VE(schnitt - E0)],
          teil && ['geteilt durch', eur(schnitt), 1],
        ]) +
        zwischen('Dividendenrendite je Aktie') +
        balken(
          P.filter((q) => q.ende > 0)
            .map((q) => ({
              n: q.w.n,
              z: `${eur(q.div, 0)} von ${eur(q.endeZ, 0)}`,
              v: q.div / q.endeZ,
              id: q.id,
              ziel: zuFenster('dw', q.id),
            }))
            .sort((a, b) => b.v - a.v),
          (v) => PZ(v),
        ),
    };
  },
  // Jahr gegenüber Vorjahr
  vj(x, { J, VJ, g, P }) {
    const v0 = sum(VJ),
      titel = `${J} gegenüber ${J - 1}`;
    if (J <= J0 || !v0) return { titel, wert: '–', unter: 'Für das Vorjahr gibt es keine Daten.', inhalt: '' };
    return {
      titel,
      wert: VE(g - v0),
      unter: `${VZ(g / v0 - 1)}, ${bnWort()}`,
      inhalt:
        zeilen([
          [J, eur(g)],
          [J - 1, eur(v0)],
        ]) +
        zwischen('Beitrag der Aktien') +
        balken(
          P.map((q) => ({
            n: q.w.n,
            v: q.div - sum(VJ.filter((z) => z.id === q.id)),
            id: q.id,
            ziel: zuFenster('je', q.id),
          })).sort((a, b) => b.v - a.v),
          (v) => VE(v),
        ),
    };
  },
  // die größten drei Zahler
  top(x, { J, g, P }) {
    const l = [...P].sort((a, b) => b.div - a.div),
      drei = l.slice(0, 3),
      s = sum(drei, 'div');
    return {
      titel: 'Die größten drei',
      wert: PZ(s / (g || 1), 0),
      unter: `${eur(s)} von ${eur(g)} ${gesamt() ? 'insgesamt' : `im Jahr ${J}`}, ${bnWort()}`,
      inhalt:
        balken(
          drei.map((q) => ({ n: q.w.n, z: PZ(q.div / (g || 1)), v: q.div, id: q.id, ziel: zuFenster('dw', q.id) })),
        ) + (l.length > 3 ? zeilen([[`Die übrigen ${l.length - 3}`, eur(g - s)]]) : ''),
    };
  },
};
// Branche oder Währung, nach Dividende ('div') oder Depotwert ('v')
function gruppenFenster(x, { J, g, P, V0 }, nach, feld) {
  const div = feld === 'div',
    l = P.filter((q) => gruppe(q.w, nach === 'w' ? 'w' : 'b') === x && q[feld] > 0).sort((a, b) => b[feld] - a[feld]),
    s = sum(l, feld);
  return {
    titel: esc(x),
    wert: eur(s),
    unter: `${PZ(s / (div ? g || 1 : V0))} ${div ? `deiner Dividenden ${J}, ${bnWort()}` : 'deines Depotwerts'}. ${l.length === 1 ? 'Dahinter steht eine Aktie' : `Dahinter stehen ${l.length} Aktien`}.`,
    inhalt: balken(
      l.map((q) => ({
        n: q.w.n,
        z: `${PZ(q[feld] / (s || 1))} davon${div ? '' : `<br>${stk(q)} × ${eur(q.w.kurs)}`}`,
        v: q[feld],
        id: q.id,
        ziel: zuWert(q.id),
      })),
    ),
  };
}

// Öffnet ein Fenster, v ist „Art|Bezug“, zum Beispiel „mo|5“ für den Mai
const detail = (v, zurueck) => gezeigt(() => fenster(v, zurueck));
function fenster(v, zurueck) {
  if (!zurueck) WEG.push(v);
  const i = v.indexOf('|'),
    x = v.slice(i + 1),
    J = gesamt() ? 'gesamt' : S.jahr,
    A = alle(),
    L = imZeitraum(A),
    nj = naechstesJahr();
  const P = ids().map((id) => {
    const e = posEnde(id, wertJahr());
    return {
      id,
      ...pos(id),
      // Wert am Ende des gewählten Jahres und im Schnitt dieses Jahres
      ende: e.v,
      endeZ: e.vz,
      div: sum(L.filter((z) => z.id === id)),
      // Dividende je Aktie im nächsten Jahr
      dn: dpsJahr(id, nj),
    };
  });
  const p = P.find((q) => q.id === x),
    f = FENSTER[v.slice(0, i)](x, {
      J,
      A,
      L,
      VJ: imJahr(A, J - 1),
      g: sum(L),
      nj,
      P,
      V0: sum(P, 'v') || 1,
      E0: sum(P, 'ende') || 1,
      p,
    }),
    fuss = f.aktie ? `<button class="b" ${zuWert(f.aktie)}>Aktie öffnen</button>` : f.fuss || '';
  $('#d').innerHTML =
    `<div class="det"><div><h1 id="dt" tabindex="-1" style="outline:none">${p ? pkt(p.id) : ''}${f.titel}</h1>${f.wert ? `<div class="gross" style="font-size:36px;margin-top:4px">${f.wert}</div>` : ''}<p class="mu">${f.unter}</p></div>${f.inhalt}<div class="fuss">${fuss}${WEG.length > 1 ? '<button class="b" data-a="dzur">Zurück</button>' : ''}<button class="b v" data-a="zu">Schließen</button></div></div>`;
  if (!$('#d').open) $('#d').showModal();
  $('#d').scrollTop = 0;
  $('#dt').focus({ preventScroll: true });
}
