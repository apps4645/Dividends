// Holt werktags Schlusskurse und Verläufe (Yahoo Finance) und Wechselkurse (EZB) und schreibt sie in die private Airtable-Base.
// Dieses Protokoll ist öffentlich: nie Namen, Kürzel, Kurse oder Anzahlen ausgeben, nur Zeilennummern.
const BASIS = 'appM0aYNN0tbdqS6Y',
  KEY = process.env.AIRTABLE_TOKEN;
// Die Adressen lassen sich für Tests umlenken
const AT = process.env.AT_URL || 'https://api.airtable.com/v0/',
  YF = process.env.KURS_URL || 'https://query1.finance.yahoo.com/v8/finance/chart/',
  EZB = process.env.EZB_URL || 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml',
  PAUSE = +(process.env.PAUSE || 1500);
const EINHEIT = { Pence: 'GBp', USD: 'USD', EUR: 'EUR' },
  BEGINN = '2018-12-24';

// Fehler, deren Text ins öffentliche Protokoll darf
class Info extends Error {}
const kurz = (e) => (e instanceof Info ? e.message : 'nicht erreichbar oder unlesbar'),
  warte = (ms) => new Promise((r) => setTimeout(r, ms)),
  tagVon = (ms) => new Date(ms).toISOString().slice(0, 10),
  vorTagen = (n) => tagVon(Date.now() - n * 864e5),
  rund = (x) => +x.toFixed(4);
let fehler = 0;
async function versuche(was, f) {
  try {
    return await f();
  } catch (e) {
    fehler++;
    console.log(`! ${was}: ${kurz(e)}`);
  }
}

async function at(pfad, o = {}) {
  const a = await fetch(AT + BASIS + '/' + pfad, {
    ...o,
    headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!a.ok) throw new Info('Airtable HTTP ' + a.status);
  await warte(250);
  return a.json();
}
async function lesen(tabelle) {
  const l = [];
  let ab = '';
  do {
    const d = await at(`${tabelle}?pageSize=100${ab && '&offset=' + encodeURIComponent(ab)}`);
    l.push(...d.records);
    ab = d.offset || '';
  } while (ab);
  return l;
}
// Airtable nimmt höchstens zehn Zeilen auf einmal
async function schreiben(tabelle, zeilen, mehr = {}) {
  for (let i = 0; i < zeilen.length; i += 10)
    await at(tabelle, { method: 'PATCH', body: JSON.stringify({ ...mehr, records: zeilen.slice(i, i + 10) }) });
}

// Tägliche Schlusskurse seit BEGINN als [[Tag, Kurs], …], bereinigt um Aktiensplits
async function verlauf(symbol, waehrung) {
  let a;
  for (let i = 0; i < 3; i++) {
    await warte(i ? PAUSE * 10 : PAUSE);
    a = await fetch(YF + encodeURIComponent(symbol) + '?range=10y&interval=1d', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(20000),
    });
    if (a.status !== 429) break;
  }
  if (!a.ok) throw new Info('HTTP ' + a.status);
  const e = (await a.json()).chart?.result?.[0],
    c = e?.indicators?.quote?.[0]?.close || [];
  if (!waehrung || e?.meta?.currency !== waehrung) throw new Info('Währung passt nicht');
  // zwei Stunden dazu, weil Devisentage in der Sommerzeit schon um 23 Uhr UTC beginnen
  const l = (e.timestamp || [])
    .map((t, i) => [tagVon((t + 7200) * 1000), c[i]])
    .filter(([tag, k]) => k > 0 && tag >= BEGINN)
    .map(([tag, k]) => [tag, rund(k)]);
  if (!l.length || l.at(-1)[0] < vorTagen(10)) throw new Info('kein aktueller Kurs');
  return l;
}
// Letzter Wert je Abschnitt, als Zeilen „Schlüssel: Wert“
function zeilen(l, abschnitt, name = abschnitt) {
  const m = new Map();
  for (const x of l) m.set(abschnitt(x[0]), x);
  return [...m.values()].map(([tag, k]) => `${name(tag)}: ${k}`).join('\n');
}
// Tag 4 nach dem 1.1.1970 war ein Montag, so beginnt jede Woche am Montag
const woche = (tag) => Math.floor((Date.parse(tag) / 864e5 - 4) / 7),
  jahr = (tag) => tag.slice(0, 4),
  jeWoche = (l) => zeilen(l, woche, (tag) => tag);

async function aktie(z) {
  const l = await verlauf(z.Symbol, EINHEIT[z['Kurswährung']]),
    [tag, k] = l.at(-1);
  if (z.Kurs > 0 && Math.abs(k / z.Kurs - 1) > 0.4) throw new Info('Sprung über 40 %, bitte prüfen');
  const f = { Kurs: k, Kurstag: tag },
    vorJahr = l.findLast((x) => x[0] <= jahr(tag) - 1 + tag.slice(4)),
    enden = zeilen(
      l.filter((x) => jahr(x[0]) < jahr(tag) && x[0] >= '2019'),
      jahr,
    );
  if (vorJahr) f.Vorjahreskurs = vorJahr[1];
  if (enden) f.Jahresendkurse = enden;
  return f;
}
async function aktien() {
  const neu = [];
  for (const [i, z] of (await lesen('Aktien')).entries())
    if (z.fields.Symbol) {
      const fields = await versuche(`Zeile ${i + 1}`, () => aktie(z.fields));
      if (fields) neu.push({ id: z.id, fields });
    }
  await schreiben('Aktien', neu);
  if (!neu.length) throw new Info('kein einziger Kurs');
  console.log('Aktienkurse eingetragen');
}
// Indizes zum Vergleich, dargestellt durch ETFs in Euro
async function indizes() {
  const neu = [];
  for (const [i, z] of (await lesen('Vergleich')).entries())
    if (z.fields.Symbol)
      await versuche(`Vergleich ${i + 1}`, async () => {
        const l = await verlauf(z.fields.Symbol, 'EUR');
        neu.push({ id: z.id, fields: { Kurse: jeWoche(l), Kurstag: l.at(-1)[0] } });
      });
  await schreiben('Vergleich', neu);
  console.log('Vergleiche eingetragen');
}
// Heutiger Kurs von der EZB, der Verlauf für gezahlte Dividenden von Yahoo
async function wechselkurse() {
  const x = await (await fetch(EZB, { signal: AbortSignal.timeout(20000) })).text(),
    heute = (c) => +(x.match(new RegExp(`currency=['"]${c}['"] rate=['"]([\\d.]+)`)) || [])[1],
    Tag = (x.match(/time=['"]([\d-]+)/) || [])[1];
  const neu = [];
  for (const c of ['USD', 'GBP']) {
    if (!(heute(c) > 0) || !Tag) throw new Info('Antwort unlesbar');
    const l = await versuche('Verlauf ' + c, () => verlauf(`EUR${c}=X`, c));
    neu.push({ fields: { Währung: c, 'Kurs je Euro': heute(c), Tag, ...(l && { Verlauf: jeWoche(l) }) } });
  }
  await schreiben('Wechselkurse', neu, { performUpsert: { fieldsToMergeOn: ['Währung'] } });
  console.log('Wechselkurse eingetragen');
}

if (!KEY) console.log('Es fehlt noch das Secret AIRTABLE_TOKEN. Nichts zu tun.');
else {
  await versuche('Aktien', aktien);
  await versuche('Vergleich', indizes);
  await versuche('Wechselkurse', wechselkurse);
  // GitHub meldet einen roten Lauf per E-Mail
  if (fehler) process.exitCode = 1;
}
