'use strict';
// Zustand, Formate und das Einlesen der Airtable-Tabellen.

// Alle Aktien, Dividenden und Kurse kommen aus einer privaten Airtable-Base, Käufe und Verkäufe ebenso (Tabelle „Transaktionen“). Hier steht keine einzige Aktie.
const BASIS = 'appM0aYNN0tbdqS6Y',
  LS = 'dividenden-v1',
  EINH = { USD: '$', EUR: '€', Pence: 'Pence' };
let FX = { '€': 1, $: 1, Pence: 1 },
  WERTE = {},
  HIN = {},
  KURSE = { tag: '', alt: 0 },
  KURSINFO = '',
  TOKEN = '',
  DATEN = null,
  laden = 0;
const tagLang = (d) =>
  new Date(d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
const kursText = () =>
  KURSE.tag
    ? `Schlusskurse vom ${tagLang(KURSE.tag)}${KURSE.alt ? `, einzelne noch vom ${tagLang(KURSE.alt)}` : ''}`
    : 'Noch keine Kurse';
const istTag = (x) => /^\d{4}-\d\d-\d\d$/.test(x || '');
function uebernimm(d) {
  const fx = { '€': 1 };
  for (const z of d.fx) {
    if (z['Währung'] === 'USD' && z['Kurs je Euro'] > 0) fx.$ = 1 / z['Kurs je Euro'];
    if (z['Währung'] === 'GBP' && z['Kurs je Euro'] > 0) fx.Pence = 1 / z['Kurs je Euro'] / 100;
  }
  if (!fx.$ || !fx.Pence) throw Error('In der Tabelle „Wechselkurse“ fehlen USD oder GBP.');
  const W = {},
    H = {},
    name = {},
    T = [];
  for (const a of d.aktien) {
    const id = String(a.ISIN || '').trim(),
      u = EINH[a['Kurswährung']];
    if (!id || !a.Aktie || !u) continue;
    const f = fx[u],
      zeilen = String(a['Auffällig'] || '')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
    for (const x of zeilen) {
      const m = x.match(/^(20\d\d): *(.+)/);
      if (m) H[id + m[1]] = m[2];
    }
    W[id] = {
      n: a.Aktie,
      isin: id,
      wkn: a.WKN || '',
      b: a.Branche || '',
      u,
      kurs: (a.Kurs || 0) * f,
      alt: a.Vorjahreskurs > 0 ? a.Vorjahreskurs * f : 0,
      gw: a['Gewinn erwartet'] > 0 ? a['Gewinn erwartet'] * f : 0,
      art: a.Gewinnart && a.Gewinnart !== 'Gewinn' ? a.Gewinnart : '',
      q: +a.Quellensteuer || 0,
      tf: Math.min(1, Math.max(0, +a.Teilfreistellung || 0)),
      info: a.Hinweis || '',
      merk: zeilen.filter((x) => !/^20\d\d:/.test(x)),
      gebot: (a.Angebotspreis || 0) * f,
      gtext: a.Angebotstext || '',
      ab: a['Dividende entfällt ab'] || '',
      je: {},
      z: [],
    };
    // Zeilen „2024: 28,79“. Fehlt das Vorjahr, dient im Dezember der Kurs von vor einem Jahr.
    for (const m of String(a.Jahresendkurse || '').matchAll(/(20\d\d): *([\d.,]+)/g)) W[id].je[m[1]] = num(m[2]) * f;
    if (W[id].alt && /-12-/.test(a.Kurstag)) W[id].je[a.Kurstag.slice(0, 4) - 1] ||= W[id].alt;
    name[a.Aktie.trim().toLowerCase()] = id;
    if (a.Kurs > 0 && istTag(a.Kurstag)) T.push(a.Kurstag);
  }
  for (const z of d.div) {
    const w =
      W[z.ISIN] ||
      W[
        name[
          String(z.Aktie || '')
            .trim()
            .toLowerCase()
        ]
      ];
    if (!w || !istTag(z['Ex-Tag']) || !istTag(z.Zahltag) || !(z.Betrag > 0)) continue;
    const u = EINH[z['Währung']] || w.u;
    w.z.push([z['Ex-Tag'], z.Zahltag, z.Betrag, z.Status === 'geschätzt' ? 's' : '', u]);
  }
  for (const w of Object.values(W)) w.z.sort((a, b) => (a[1] < b[1] ? -1 : 1));
  if (!Object.keys(W).length) throw Error('In der Tabelle „Aktien“ steht noch nichts.');
  FX = fx;
  WERTE = W;
  HIN = H;
  T.sort();
  KURSE = { tag: T.at(-1) || '', alt: T.length && T[0] < T.at(-1) ? T[0] : 0 };
  KURSINFO = `1 € = ${de(1 / fx.Pence / 100, 5)} £ und ${de(1 / fx.$, 4)} $`;
  DATEN = d;
}
const M = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];
const $ = (q) => document.querySelector(q),
  esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const de = (v, n = 2) => v.toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n }),
  eur = (v, n = 2) => de(v, n) + ' €';
const num = (x) => {
  x = String(x).trim();
  if (x.includes(',')) x = x.replace(/\./g, '').replace(',', '.');
  const v = parseFloat(x);
  return isFinite(v) ? v : 0;
};
const datumHeute = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
const heute = datumHeute();
const naechstesJahr = () => Math.min(J1, +heute.slice(0, 4) + 1);
const dat = (s, l) => {
  const [a, b, c] = s.split('-');
  return +c + '. ' + (l ? M[b - 1] + ' ' + a : M[b - 1].slice(0, 3));
};
const WORT = { paid: 'gezahlt', ann: 'angekündigt', est: 'geschätzt' };
const VERSION = '2.0';
const J0 = 2024,
  J1 = 2028;
let S = {
  tab: 'start',
  jahr: Math.min(J1, Math.max(J0, +heute.slice(0, 4))),
  mon: +heute.slice(5, 7),
  wert: null,
  netto: false,
};
let E = { modus: 'auto', farben: {}, frei: 1000, ki: 0, ueb: false },
  K = [],
  OFFEN = [],
  TZEIT = 0,
  UNLESBAR = 0,
  bereit = false,
  speicher = '';

const PZ = (v, n = 1) => de(v * 100, n) + ' %',
  VZ = (v, n = 1) => (v > 0 ? '+' : v < 0 ? '− ' : '') + de(Math.abs(v) * 100, n) + ' %',
  VE = (v, n = 0) => (v > 0 ? '+' : v < 0 ? '− ' : '') + eur(Math.abs(v), n);
