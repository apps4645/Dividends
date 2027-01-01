// Holt täglich Schlagzeilen aus Google News zu den Aktien im Depot und schreibt sie in die private Airtable-Base.
import { Info, PAUSE, lesen, schreiben, start, tagVon, versuche, vorTagen, warte } from './hilfe.mjs';

const GN = process.env.NEWS_URL || 'https://news.google.com/rss/search',
  // Ausgabe und Wörter, die eine Meldung über die Firma als Geldanlage erkennen lassen
  DEUTSCH = ['hl=de&gl=DE&ceid=DE:de', 'Aktie OR Dividende OR Quartal OR Umsatz OR Übernahme OR Konzern'],
  ENGLISCH = ['hl=en-US&gl=US&ceid=US:en', 'shares OR dividend OR earnings OR revenue OR merger'],
  TAGE = 21,
  HOECHSTENS = 15;

// Das erste passende Thema zählt
const THEMEN = [
  ['Dividende', /dividend/i],
  ['Übernahme', /übernahme|übernimm|übernehm|fusion|abspalt|takeover|merger|acqui|buyout|spin-?off/i],
  ['Prognose', /prognose|ausblick|gewinnwarnung|guidance|outlook|forecast/i],
  ['Zahlen', /quartal|bilanz|umsatz|ergebnis|\bgewinn\b|jahreszahlen|earnings|results|revenue|profit/i],
  ['Analysten', /kursziel|analyst|price target|upgrade|downgrade/i],
];
// Kein Neuigkeitswert, auch wenn ein Thema passt
const FUELLER = [
  // Rückblicke und Rechenspiele: „So viel hättest du verdient“, „A $300,000 Portfolio in …“
  /hätte|so viel .*(verdien|verlor|gewonn)|\$[\d,]+ (portfolio|in |from )|decade ago|year-old|which .*dividend/i,
  // Meldungen über einzelne Fondskäufe
  /\b(LLC|LLP|Ltd|Advisors?|Wealth|Capital|Asset Management)\b.*\b(shares|stake|position|holdings?)\b|\b(shares|stake|position|holdings?)\b.*\b(LLC|LLP|Ltd|Advisors?|Wealth|Capital|Asset Management)\b/i,
  // Dauerseiten der Börsenportale, erkennbar an ISIN, WKN oder festen Überschriften
  /\b[A-Z]{2}[A-Z\d]{9}\d\b|\|\s*[A-Z\d]{6}\s*$|\bAKTIE\b.*[|:]/,
  /realtime|orderbuch|konsensus|aktienkurs,|stock (forecast|price)|prognose[,\d ]*(&|chance)|prognosen &|porträt:|\betf kurs\b|alle aktuellen kurse|market cap\b|AI analysen|(buy|sell|hold)( rating)? on/i,
  // Charttechnik und Tageszeiten
  /-linie\b|chartanalyse|-(jahres|wochen|monats)-?\s?(hoch|tief)|aktie news:|\b(vormittag|nachmittag|mittag|abend)s?\b|botsi|stück gehandelt|prozent (niedriger|höher)|handel aktuell/i,
];
// Reine Kursbewegungen, zählen nur mit Thema
const KURS =
  /(aktie|kurs|papier|anteil|shares?|stock|index|börse).*(steig|stieg|fällt|fiel|verlier|verlust|gewinnt|zulegen|legt|gibt nach|leichter|fester|aktuell|plus|minus|rot|grün|rise|fall|gain|drop|slip|jump)/i;

const klartext = (t) =>
  t
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(lt|gt|quot|apos|amp|nbsp));/gi, (_, d, h, n) =>
      n
        ? { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&', nbsp: ' ' }[n.toLowerCase()]
        : String.fromCodePoint(d || parseInt(h, 16)),
    )
    .replace(/\s+/g, ' ')
    .trim();
const feld = (x, n) => klartext((x.match(new RegExp(`<${n}(?: [^>]*)?>(.*?)</${n}>`, 's')) || [])[1] || '');

// Meldet Google „zu viele Anfragen“ (429), hilft eine halbe Minute Pause. Im ganzen Lauf höchstens zehnmal, damit er rechtzeitig fertig wird.
let geduld = 10;
async function holen(begriffe, [ausgabe, woerter]) {
  const q = `(${begriffe.map((b) => `"${b}"`).join(' OR ')}) (${woerter}) when:${TAGE}d`;
  let a;
  for (let i = 0; i < 4; i++) {
    await warte(i ? PAUSE * 20 : PAUSE);
    a = await fetch(`${GN}?q=${encodeURIComponent(q)}&${ausgabe}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(20000),
    });
    if (a.status !== 429 || geduld-- <= 0) break;
  }
  if (!a.ok) throw new Info('HTTP ' + a.status);
  const x = await a.text();
  if (!x.includes('<rss')) throw new Info('Antwort unlesbar');
  return [...x.matchAll(/<item>(.*?)<\/item>/gs)].map(([, m]) => {
    const quelle = feld(m, 'source'),
      titel = feld(m, 'title'),
      zeit = Date.parse(feld(m, 'pubDate'));
    return {
      tag: zeit ? tagVon(zeit) : '',
      quelle,
      titel: titel.endsWith(' - ' + quelle) ? titel.slice(0, -quelle.length - 3) : titel,
      url: feld(m, 'link'),
    };
  });
}
// Dieselbe Meldung steht oft auf mehreren Seiten: mehr als die Hälfte der längeren Wörter gleich
const worte = (t) => new Set(t.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []);
function gleich(a, b) {
  const x = worte(a),
    y = worte(b),
    n = [...x].filter((w) => y.has(w)).length;
  return n / Math.max(1, Math.min(x.size, y.size)) > 0.6;
}
function auswahl(l, begriffe) {
  const nenntFirma = new RegExp(
    `(?<![\\p{L}\\d])(${begriffe.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\d])`,
    'u',
  );
  const gut = [];
  for (const m of l.sort((a, b) => (a.tag < b.tag ? 1 : -1))) {
    m.thema = THEMEN.find(([, r]) => r.test(m.titel))?.[0] || '';
    if (
      m.tag >= vorTagen(TAGE) &&
      m.url.startsWith('https://') &&
      nenntFirma.test(m.titel) &&
      !FUELLER.some((r) => r.test(m.titel)) &&
      (m.thema || !KURS.test(m.titel)) &&
      !gut.some((g) => gleich(g.titel, m.titel))
    )
      gut.push(m);
  }
  return gut.slice(0, HOECHSTENS);
}
async function meldungen(z) {
  const begriffe = (z['News-Suche'] || z.Aktie)
    .split(',')
    .map((b) => b.trim())
    .filter(Boolean);
  let l = auswahl(await holen(begriffe, DEUTSCH), begriffe);
  if (l.length < 4) l = auswahl([...l, ...(await holen(begriffe, ENGLISCH))], begriffe);
  return l.map((m) => [m.tag, m.thema, m.quelle, m.titel, m.url].join('\t')).join('\n');
}
async function news() {
  const klein = (t) =>
      String(t || '')
        .trim()
        .toLowerCase(),
    aktien = await lesen('Aktien'),
    isin = Object.fromEntries(aktien.map(({ fields: f }) => [klein(f.Aktie), f.ISIN])),
    bestand = {};
  for (const { fields: f } of await lesen('Transaktionen')) {
    const id = f.ISIN || isin[klein(f.Aktie)];
    bestand[id] = (bestand[id] || 0) + (f.Art === 'Verkauf' ? -1 : 1) * (+f['Stückzahl'] || 0);
  }
  const neu = [];
  let versucht = 0;
  for (const [i, { fields: z }] of aktien.entries()) {
    if (!z.ISIN || !z.Aktie || !(bestand[z.ISIN] > 0) || z['News-Suche'] === '-') continue;
    versucht++;
    const text = await versuche(`Zeile ${i + 1}`, () => meldungen(z));
    // auch ohne Treffer schreiben, sonst bleiben alte Meldungen stehen
    if (text != null)
      neu.push({ fields: { ISIN: z.ISIN, Aktie: z.Aktie, Stand: tagVon(Date.now()), Meldungen: text } });
  }
  await schreiben('News', neu, { performUpsert: { fieldsToMergeOn: ['ISIN'] } });
  if (versucht && !neu.some((n) => n.fields.Meldungen)) throw new Info('keine einzige Meldung');
  console.log('News eingetragen');
}

await start(['News', news]);
