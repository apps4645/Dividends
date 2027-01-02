'use strict';
// Zustand, Formate und das Einlesen der Airtable-Tabellen.

// Alle Aktien, Dividenden und Kurse kommen aus einer privaten Airtable-Base, Käufe und Verkäufe ebenso (Tabelle „Transaktionen“). Hier steht keine einzige Aktie.
const BASIS = 'appM0aYNN0tbdqS6Y',
  // Einträge im Speicher des Geräts: Eingaben und Einstellungen, getrennt davon die viel größeren Daten aus Airtable
  LS = 'dividenden-v1',
  LSD = 'dividenden-daten',
  EINH = { USD: '$', EUR: '€', Pence: 'Pence' };
// FX: Euro je Einheit heute, FX_ALT: Verlauf in Einheiten je Euro, FX_BANK: EZB-Kurse und Aufschlag der Bank für gezahlte Dividenden, VERWAIST: Dividenden ohne passende Aktie
let FX_ALT = {},
  FX_BANK = {},
  FX = { '€': 1, $: 1, Pence: 1 },
  WERTE = {},
  HIN = {},
  INDEX = [],
  VERWAIST = 0,
  NEWS = [],
  KURSINFO = '',
  TOKEN = '',
  DATEN = null,
  laden = 0;
const tagLang = (d) =>
  new Date(d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
// Neuester und ältester Kurstag der Aktien im Depot. Nur gesuchte Aktien zählen nicht, solange es ein Depot gibt.
function kurstage() {
  const tage = (l) =>
      l
        .map((id) => WERTE[id])
        .filter((w) => w?.kurs > 0 && w.tag)
        .map((w) => w.tag)
        .sort(),
    depot = tage(aktiv()),
    T = depot.length ? depot : tage(Object.keys(WERTE));
  return { neu: T.at(-1) || '', alt: T[0] || '' };
}
function kursText() {
  const { neu, alt } = kurstage();
  return neu
    ? `Schlusskurse vom ${tagLang(neu)}${alt < neu ? `, einzelne noch vom ${tagLang(alt)}` : ''}`
    : 'Noch keine Kurse';
}
const istTag = (x) => /^\d{4}-\d\d-\d\d$/.test(x || '');
// Zeilen „2026-12-23: 111,4“ -> [[Tageszahl, Wert], …]
const TAG = (d) => Date.parse(d + 'T12:00Z') / 864e5,
  TAGNAME = (t) => new Date(t * 864e5).toISOString().slice(0, 10);
const verlauf = (text) =>
  stufen([...String(text || '').matchAll(/(20\d\d-\d\d-\d\d): *([\d.,]+)/g)].map((m) => [TAG(m[1]), num(m[2])]));
// Stehen im Verlauf Tageskurse, gilt am Wochenende und an Feiertagen der letzte Schlusskurs
function stufen(l) {
  l.stufe = l.length > 1 && (l.at(-1)[0] - l[0][0]) / (l.length - 1) < 3;
  return l;
}
// Stelle des ersten Eintrags ab diesem Tag in einem Verlauf [[Tag, Wert], …], die Länge, wenn keiner mehr kommt
function abTag(l, t) {
  let u = 0,
    o = l.length;
  while (u < o) {
    const m = (u + o) >> 1;
    if (l[m][0] < t) u = m + 1;
    else o = m;
  }
  return u;
}
// Stand eines Verlaufs [[Tag, Wert], …] an einem Tag, zwischen zwei Wochenwerten gleichmäßig verteilt. Vor dem Beginn gibt es keinen.
function standAm(l, t) {
  const u = abTag(l, t);
  if (u === l.length) return l.at(-1)[1];
  if (!u) return l[0][0] - t > 7 ? null : l[0][1];
  const [a, x] = l[u - 1],
    [b, y] = l[u];
  if (l.stufe) return t < b ? x : y;
  return x * Math.pow(y / x, (t - a) / (b - a));
}
// Am 29. Februar zählt der 28. Februar des Vorjahres
const vorEinemJahr = (tag) => tag.slice(0, 4) - 1 + tag.slice(4).replace('-02-29', '-02-28');
// Was eine Einheit der Währung an einem Tag in Euro wert war. Für heute und später gilt der aktuelle EZB-Kurs.
const euroAm = (t, u) => {
    const l = FX_ALT[u];
    if (!l?.length || t >= l.at(-1)[0]) return FX[u];
    return 1 / (standAm(l, t) ?? l[0][1]) / (u === 'Pence' ? 100 : 1);
  },
  inEuro = (tag, u) => euroAm(TAG(tag), u);
// Schlusskurse einer Aktie in Euro als [[Tageszahl, Kurs], …], erst bei Bedarf gelesen. Text: erster Tag, dann ein Kurs je Werktag, „-“ an Feiertagen
function tageskurse(w) {
  if (w.tl) return w.tl;
  const [tag, ...k] = String(w.tk || '').split(/\s+/),
    l = [];
  if (istTag(tag)) {
    let t = TAG(tag);
    for (const x of k) {
      if (+x > 0) l.push([t, x * euroAm(t, w.u)]);
      // Tag 1 nach dem 1.1.1970 war ein Freitag, nach ihm kommt der Montag
      t += (Math.floor(t) - 1) % 7 ? 1 : 3;
    }
  }
  // Einzelne Kurse ergeben keinen Verlauf, dann schätzt die App wie ohne
  return (w.tl = stufen(l.length < 20 ? [] : l));
}
// Firmenprofil. „Umsatzquellen“ hat eine Überschrift und danach Zeilen wie „Mieten: 91,7 %“.
function profil(a) {
  const zeilen = (t) =>
    String(t || '')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  const anteile = [],
    text = [];
  for (const x of zeilen(a.Umsatzquellen)) {
    const m = x.match(/^(.+): *([\d.,]+) *%$/);
    if (m) anteile.push({ n: m[1], v: num(m[2]) / 100 });
    else text.push(x);
  }
  const p = {
    was: zeilen(a['Geschäft']),
    modell: zeilen(a['Geschäftsmodell']),
    lage: zeilen(a['Worauf es ankommt']),
    groesse: zeilen(a['Größe']),
    text,
    anteile,
  };
  if (!Object.values(p).some((l) => l.length)) return null;
  return { ...p, quelle: /^https:\/\//.test(a.Profilquelle || '') ? a.Profilquelle : '' };
}
// Zeilen „Tag, Thema, Quelle, Titel, Adresse“ mit Tabulatoren dazwischen, neueste zuerst, höchstens 30 Tage alt
const schlagzeilen = (l) =>
  l
    .flatMap((z) =>
      String(z.Meldungen || '')
        .split('\n')
        .map((x) => x.split('\t'))
        .filter((x) => istTag(x[0]) && TAG(heute) - TAG(x[0]) < 30 && x[3] && /^https:\/\//.test(x[4]))
        .map(([tag, thema, quelle, titel, url]) => ({ id: z.ISIN, tag, thema, quelle, titel, url })),
    )
    .sort((a, b) => (a.tag < b.tag ? 1 : a.tag > b.tag ? -1 : 0));
function uebernimm(d) {
  const [usd, gbp] = ['USD', 'GBP'].map((c) => d.fx.find((z) => z['Währung'] === c && z['Kurs je Euro'] > 0));
  if (!usd || !gbp) throw Error('In der Tabelle „Wechselkurse“ fehlen USD oder GBP.');
  if (!d.aktien.some((a) => a.ISIN && a.Aktie)) throw Error('In der Tabelle „Aktien“ steht noch nichts.');
  FX = { '€': 1, $: 1 / usd['Kurs je Euro'], Pence: 1 / gbp['Kurs je Euro'] / 100 };
  FX_ALT = { $: verlauf(usd.Verlauf), Pence: verlauf(gbp.Verlauf) };
  const bank = (z) => ({ l: verlauf(z['EZB-Verlauf']), auf: +z.Bankaufschlag || 0 });
  FX_BANK = { $: bank(usd), Pence: bank(gbp) };
  const W = {},
    H = {},
    name = {};
  let verwaist = 0;
  for (const a of d.aktien) {
    const id = String(a.ISIN || '').trim(),
      u = EINH[a['Kurswährung']];
    if (!id || !a.Aktie || !u) continue;
    const f = FX[u],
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
      alt: a.Vorjahreskurs > 0 && istTag(a.Kurstag) ? a.Vorjahreskurs * inEuro(vorEinemJahr(a.Kurstag), u) : 0,
      gw: a['Gewinn erwartet'] > 0 ? a['Gewinn erwartet'] * f : 0,
      art: a.Gewinnart && a.Gewinnart !== 'Gewinn' ? a.Gewinnart : '',
      q: +a.Quellensteuer || 0,
      tf: Math.min(1, Math.max(0, +a.Teilfreistellung || 0)),
      info: a.Hinweis || '',
      profil: profil(a),
      bericht: String(a.Analyse || '').trim(),
      merk: zeilen.filter((x) => !/^20\d\d:/.test(x)),
      gebot: (a.Angebotspreis || 0) * f,
      gtext: a.Angebotstext || '',
      ab: a['Dividende entfällt ab'] || '',
      von: String(a['Abspaltung von'] || '').trim(),
      tag: istTag(a.Kurstag) ? a.Kurstag : '',
      tk: a.Tageskurse || '',
      je: {},
      // einzelne frühere Schlusskurse, Zeilen „2022-04-11: 24,78“ im selben Feld wie die Jahresendkurse
      einzel: verlauf(a.Jahresendkurse).map(([t, k]) => [t, k * euroAm(t, u)]),
      gj: {},
      gjText: '',
      z: [],
    };
    // Zeilen „2024: 28,79“. Fehlt das Vorjahr, dient im Dezember der Kurs von vor einem Jahr.
    for (const m of String(a.Jahresendkurse || '').matchAll(/(20\d\d): *([\d.,]+)/g))
      W[id].je[m[1]] = num(m[2]) * inEuro(m[1] + '-12-31', u);
    // Gewinn je Aktie früherer Jahre, Zeilen „2024: 3,51“ oder „2024: 3,76 $“. Zeilen ohne Jahr sind Hinweise.
    for (const x of String(a['Gewinn je Jahr'] || '')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)) {
      const m = x.match(/^(20\d\d): *(-?[\d.,]+) *(\$|€|Pence)?$/);
      if (m) W[id].gj[m[1]] = { v: num(m[2]), u: m[3] || u };
      else W[id].gjText += (W[id].gjText && ' ') + x;
    }
    if (W[id].alt && /-12-/.test(a.Kurstag)) W[id].je[a.Kurstag.slice(0, 4) - 1] ||= W[id].alt;
    name[a.Aktie.trim().toLowerCase()] = id;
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
    if (!w && z.Betrag > 0) verwaist++;
    if (!w || !istTag(z['Ex-Tag']) || !istTag(z.Zahltag) || !(z.Betrag > 0)) continue;
    const u = EINH[z['Währung']] || w.u;
    w.z.push([z['Ex-Tag'], z.Zahltag, z.Betrag, z.Status === 'geschätzt' ? 's' : '', u, +z.Bankkurs || 0]);
  }
  for (const w of Object.values(W)) w.z.sort((a, b) => (a[1] < b[1] ? -1 : 1));
  WERTE = W;
  HIN = H;
  VERWAIST = verwaist;
  NEWS = schlagzeilen(d.news || []).filter((m) => W[m.id]);
  KURSINFO = `1 € = ${de(gbp['Kurs je Euro'], 5)} £ und ${de(usd['Kurs je Euro'], 4)} $`;
  INDEX = (d.vgl || [])
    .map((z) => ({
      n: String(z.Index || ''),
      etf: z.ETF || '',
      l: verlauf(z.Kurse),
    }))
    .filter((z) => z.n && z.l.length > 1);
  // Zur Auswahl stehen alle Jahre mit Dividenden, höchstens zwei in die Zukunft
  const jahre = d.div.filter((z) => istTag(z.Zahltag)).map((z) => +z.Zahltag.slice(0, 4));
  J1 = Math.max(DIESES, Math.min(DIESES + 2, Math.max(0, ...jahre)));
  J0 = Math.min(DIESES, ...jahre);
  S.jahr = Math.min(J1, Math.max(J0, S.jahr));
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
// \u00a0 ist ein Leerzeichen, an dem die Zeile nicht umbricht
const FORMAT = [];
const de = (v, n = 2) =>
    (FORMAT[n] ??= new Intl.NumberFormat('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n })).format(v),
  // Nachkommastellen für gerundete Zahlen: Mit je einer Aktie sind sie klein, dann zählen auch die Cent
  stellen = (v) => (E.eins && Math.abs(v) < 1000 ? 2 : 0),
  eur = (v, n = 2) => de(v, n || stellen(v)) + '\u00a0€';
// Für Geld und Stück: „10.000“ meint zehntausend. Kurse wie „1.234“ liest num() dagegen als Dezimalzahl.
const zahl = (x) => num(/^\s*\d{1,3}(\.\d{3})+\s*$/.test(x) ? String(x).replace(/\./g, '') : x);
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
const DIESES = +heute.slice(0, 4);
const naechstesJahr = () => Math.min(J1, DIESES + 1);
const dat = (s, l) => {
  const [a, b, c] = s.split('-');
  return +c + '. ' + (l ? M[b - 1] + ' ' + a : M[b - 1].slice(0, 3));
};
const WORT = { paid: 'gezahlt', ann: 'angekündigt', est: 'geschätzt' };
const VERSION = '2.57';
// Erstes und letztes Jahr zum Auswählen, uebernimm() passt sie an
let J0 = 2024,
  J1 = 2028;
let S = {
  tab: 'start',
  jahr: DIESES,
  wert: null,
  netto: false,
};
let E = { modus: 'auto', ansicht: 'auto', farben: {}, frei: 1000, ki: 0, ueb: false, eins: false, voll: false },
  K = [],
  OFFEN = [],
  // Änderungen, die Airtable endgültig abgelehnt hat, als Sätze für den Hinweis in der App
  VERLOREN = [],
  TZEIT = 0,
  UNLESBAR = 0,
  bereit = false,
  speicher = '';

const PZ = (v, n = 1) => de(v * 100, n) + '\u00a0%',
  VZ = (v, n = 1) => (v > 0 ? '+' : v < 0 ? '− ' : '') + de(Math.abs(v) * 100, n) + '\u00a0%',
  VE = (v, n = 0) => (v > 0 ? '+' : v < 0 ? '− ' : '') + eur(Math.abs(v), n);
