'use strict';
// Aktienanalyse hinter dem A-Knopf der Aktienseite. Der Text steht in Airtable im Feld „Analyse“ und hat einfache Zeichen:
// „# Kurz: Überschrift“ beginnt ein Kapitel, „- Name: Text“ ist ein Punkt, „2023 | Text“ eine Zeile mit Stichwort,
// „Name | Wert | Text“ eine Kennzahl, „[Name](https://…)“ eine Quelle. „:jahre Titel“ und „:balken Titel“ zeichnen
// die Zeilen darunter bis zur nächsten Leerzeile als Grafik. Alles übrige ist ein Absatz.
function berichtLesen(text) {
  const kapitel = [];
  let stand = '',
    bild = null;
  for (const roh of String(text || '').split('\n')) {
    const x = roh.trim(),
      k = kapitel.at(-1);
    if (!x) {
      bild = null;
      continue;
    }
    const kopf = x.match(/^# *([^:]+): *(.+)$/);
    if (kopf) {
      kapitel.push({ kurz: kopf[1], titel: kopf[2], teile: [] });
      bild = null;
      continue;
    }
    if (!k) {
      stand ||= x;
      continue;
    }
    const grafik = x.match(/^:(jahre|balken) +(.+)$/);
    if (grafik) {
      const [titel, ...reihen] = grafik[2].split('|').map((q) => q.trim());
      bild = { art: grafik[1], titel, reihen, zeilen: [] };
      k.teile.push(bild);
      continue;
    }
    const spalten = x.split('|').map((q) => q.trim()),
      quelle = x.match(/^\[(.+)\]\((https:\/\/[^\s"'<>]+)\)$/),
      punkt = x.match(/^- *([^:]+): *(.+)$/);
    if (bild && spalten.length > 1) bild.zeilen.push(spalten);
    else if (quelle) k.teile.push({ art: 'quelle', name: quelle[1], url: quelle[2] });
    else if (punkt) k.teile.push({ art: 'punkt', name: punkt[1], text: punkt[2] });
    else if (spalten.length > 1) k.teile.push({ art: 'fakt', spalten });
    else k.teile.push({ art: 'text', text: x });
  }
  return { stand, kapitel };
}
// Text für die Seite, Zahl und Einheit bleiben in einer Zeile
const satz = (t) => esc(t).replace(/(\d|^[+−-]) (?=\d|%|Mrd|Mio|\$|€|£)/g, '$1\u00a0');
const vorzeichen = (t) => (/^\+/.test(t) ? ' class="plus"' : /^[−-]/.test(t) ? ' class="minus"' : '');
// Balken in Prozent der größten Zahl, Verluste in Rot
const strich = (v, mx, id) =>
  `<i style="width:${((Math.abs(v) / mx) * 100).toFixed(1)}%${v < 0 ? ';background-color:var(--minus)' : id ? fb(id) : ''}"></i>`;
const TEIL = {
  text: (t) => `<p>${satz(t.text)}</p>`,
  punkt: (t) => `<p class="punkt"><b>${satz(t.name)}</b>${satz(t.text)}</p>`,
  quelle: (t) => `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${satz(t.name)}</a>`,
  // zwei Spalten: Stichwort und Text, drei Spalten: Name, Wert und Text
  fakt: ({ spalten: [a, b, c] }) =>
    c == null
      ? `<div class="fakt"><b${vorzeichen(a)}>${satz(a)}</b><span>${satz(b)}</span></div>`
      : `<div class="punkt"><div class="fl"><b>${satz(a)}</b><b>${satz(b)}</b></div>${satz(c)}</div>`,
  balken(t, id) {
    const mx = Math.max(...t.zeilen.map((z) => Math.abs(num(z[1]))), 1e-9);
    return `<div class="anteile"><h3>${satz(t.titel)}</h3>${t.zeilen
      .map(
        ([name, wert, was = '', plus = '']) =>
          `<div><div class="fl"><b>${satz(name)}</b><span>${satz(wert.replace(/^-/, '−'))}</span></div>${strich(num(wert), mx, id)}${was || plus ? `<div class="fl mu"><span>${satz(was)}</span><span${vorzeichen(plus)}>${satz(plus)}</span></div>` : ''}</div>`,
      )
      .join('')}</div>`;
  },
  // ein Balken je Jahr, bei zwei Zahlen liegt die zweite schmaler auf der ersten
  jahre(t, id) {
    const zwei = t.reihen.length > 1,
      mx = Math.max(...t.zeilen.flatMap((z) => z.slice(1).map((x) => Math.abs(num(x)))), 1e-9),
      zahl = (x) => `<span${/^-/.test(x) ? ' class="minus"' : ''}>${satz(x.replace(/^-/, '−'))}</span>`;
    return `<div class="reihen${zwei ? ' zwei' : ''}"><h3>${satz(t.titel)}</h3>${
      zwei
        ? `<div class="mu"><span></span><span></span>${t.reihen.map((r) => `<span>${satz(r)}</span>`).join('')}</div>`
        : ''
    }${t.zeilen
      .map(
        ([jahr, ...w]) =>
          `<div><span class="mu">${satz(jahr)}</span><span class="bahnen">${w.map((x, i) => strich(num(x), mx, zwei && !i ? '' : id)).join('')}</span>${w.map(zahl).join('')}</div>`,
      )
      .join('')}</div>`;
  },
};
V.bericht = () => {
  const id = S.wert,
    w = holeWert(id),
    { stand, kapitel } = berichtLesen(w?.bericht);
  if (!kapitel.length) {
    S.tab = 'wert';
    return V.wert(alle());
  }
  const nr = Math.min(S.bk || 0, kapitel.length - 1),
    k = kapitel[nr];
  return `<section class="ganz kopf" style="${fb(id).slice(1)}"><button class="b" data-a="wert" data-v="${esc(id)}">‹ Aktie</button><h1 style="margin-top:14px">${esc(w.n)}</h1><p class="mu">Analyse${stand && `, ${esc(stand)}`}</p></section>
<section class="ganz bericht">${wahl(
    'bk',
    'Kapitel',
    nr,
    kapitel.map((q, i) => [i, esc(q.kurz)]),
  )}<h2>${esc(k.titel)}</h2>${k.teile.map((t) => TEIL[t.art](t, id)).join('')}${
    nr < kapitel.length - 1
      ? `<button class="b" data-a="bk" data-v="${nr + 1}">Weiter: ${esc(kapitel[nr + 1].kurz)}</button>`
      : ''
  }<p class="mu">Beschreibt das Geschäft und ist keine Empfehlung zum Kaufen, Halten oder Verkaufen.</p></section>`;
};
