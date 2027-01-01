// Holt werktags Schlusskurse und Verläufe (Yahoo Finance) und Wechselkurse (EZB) und schreibt sie in die private Airtable-Base.
import { Info, PAUSE, kurz, lesen, rund, schreiben, start, tagVon, versuche, vorTagen, warte } from './hilfe.mjs';

// Die Adressen lassen sich für Tests umlenken
const YF = process.env.KURS_URL || 'https://query1.finance.yahoo.com/v8/finance/chart/',
  EZB = process.env.EZB_URL || 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml',
  EZB_ALT = process.env.EZB_ALT_URL || 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml';
const EINHEIT = { Pence: 'GBp', USD: 'USD', EUR: 'EUR' },
  BEGINN = '2018-12-24';

// Yahoo führt Abspaltungen wie krumme Aktiensplits (etwa 1324:1000) und senkt damit alle Kurse davor. Hier zählt, was die Aktie damals wirklich gekostet hat.
function abspaltungen(e) {
  const l = Object.values(e.events?.splits || {}).filter((s) => Math.min(s.numerator, s.denominator) >= 1000);
  return (t, k) => l.reduce((a, s) => (t < s.date ? (a * s.numerator) / s.denominator : a), k);
}
// Tägliche Schlusskurse seit BEGINN als [[Tag, Kurs], …], bereinigt um Aktiensplits. frueher: auch Aktien, die nicht mehr gehandelt werden
async function verlauf(symbol, waehrung, frueher = false) {
  let a;
  for (let i = 0; i < 3; i++) {
    await warte(i ? PAUSE * 10 : PAUSE);
    a = await fetch(YF + encodeURIComponent(symbol) + '?range=10y&interval=1d&events=split', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(20000),
    });
    if (a.status !== 429) break;
  }
  if (!a.ok) throw new Info('HTTP ' + a.status);
  const e = (await a.json()).chart?.result?.[0],
    c = e?.indicators?.quote?.[0]?.close || [];
  if (!waehrung || e?.meta?.currency !== waehrung) throw new Info('Währung passt nicht');
  const damals = abspaltungen(e);
  // zwei Stunden dazu, weil Devisentage in der Sommerzeit schon um 23 Uhr UTC beginnen
  const l = (e.timestamp || [])
    .map((t, i) => [tagVon((t + 7200) * 1000), damals(t, c[i])])
    .filter(([tag, k]) => k > 0 && tag >= BEGINN)
    .map(([tag, k]) => [tag, rund(k)]);
  if (!l.length || (!frueher && l.at(-1)[0] < vorTagen(10))) throw new Info('kein aktueller Kurs');
  // Kürzel verschwundener Firmen liefern manchmal nur noch einen einzelnen Kurs
  if (frueher && l.length < 20) throw new Info('zu wenig Kurse');
  return l;
}
// Letzter Wert je Abschnitt, als Zeilen „Schlüssel: Wert“
function zeilen(l, abschnitt, name = abschnitt) {
  const m = new Map();
  for (const x of l) m.set(abschnitt(x[0]), x);
  return [...m.values()].map(([tag, k]) => `${name(tag)}: ${k}`).join('\n');
}
const jahr = (tag) => tag.slice(0, 4),
  jeTag = (l) => zeilen(l, (tag) => tag);
// Alle Schlusskurse platzsparend: erster Tag, dann ein Kurs je Werktag, „-“ an Feiertagen
function tageskurse(l) {
  l = l.filter(([tag]) => new Date(tag).getUTCDay() % 6);
  const m = new Map(l),
    o = [l[0][0]];
  for (let t = Date.parse(l[0][0]); t <= Date.parse(l.at(-1)[0]); t += 864e5)
    if (new Date(t).getUTCDay() % 6) o.push(m.has(tagVon(t)) ? +m.get(tagVon(t)).toPrecision(5) : '-');
  return o.join(' ');
}

async function aktie(z) {
  const l = await verlauf(z.Symbol, EINHEIT[z['Kurswährung']]),
    [tag, k] = l.at(-1);
  if (z.Kurs > 0 && Math.abs(k / z.Kurs - 1) > 0.4) throw new Info('Sprung über 40 %, bitte prüfen');
  const f = { Kurs: k, Kurstag: tag, Tageskurse: tageskurse(l) },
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
  const neu = [],
    alle = [...(await lesen('Aktien')).entries()];
  for (const [i, z] of alle)
    if (z.fields.Symbol) {
      const fields = await versuche(`Zeile ${i + 1}`, () => aktie(z.fields));
      if (fields) neu.push({ id: z.id, fields });
    }
  await schreiben('Aktien', neu);
  if (!neu.length) throw new Info('kein einziger Kurs');
  console.log('Aktienkurse eingetragen');
  // Längst verkaufte Aktien brauchen ihren Verlauf nur einmal. Findet Yahoo sie nicht mehr, ist das kein Fehler des Laufs.
  const alt = [];
  for (const [i, { id, fields: z }] of alle)
    if (!z.Symbol && z['Symbol früher'] && !z.Tageskurse)
      try {
        alt.push({
          id,
          fields: { Tageskurse: tageskurse(await verlauf(z['Symbol früher'], EINHEIT[z['Kurswährung']], true)) },
        });
      } catch (e) {
        console.log(`Zeile ${i + 1}, früherer Verlauf: ${kurz(e)}`);
      }
  await schreiben('Aktien', alt);
}
// Indizes zum Vergleich, dargestellt durch ETFs in Euro
async function indizes() {
  const neu = [];
  for (const [i, z] of (await lesen('Vergleich')).entries())
    if (z.fields.Symbol)
      await versuche(`Vergleich ${i + 1}`, async () => {
        const l = await verlauf(z.fields.Symbol, 'EUR');
        neu.push({ id: z.id, fields: { Kurse: jeTag(l), Kurstag: l.at(-1)[0] } });
      });
  await schreiben('Vergleich', neu);
  console.log('Vergleiche eingetragen');
}
// Alle EZB-Kurse seit BEGINN. Mit dem vom Vortag rechnet die App gezahlte Dividenden um
async function ezbVerlauf() {
  const a = await fetch(EZB_ALT, { signal: AbortSignal.timeout(60000) });
  if (!a.ok) throw new Info('HTTP ' + a.status);
  const tage = (await a.text()).split(/<Cube time=['"]/).slice(1);
  return (c) => {
    const l = tage
      .map((x) => [x.slice(0, 10), +(x.match(new RegExp(`currency=['"]${c}['"] rate=['"]([\\d.]+)`)) || [])[1]])
      .filter(([tag, k]) => k > 0 && tag >= BEGINN)
      .sort();
    if (!l.length || l.at(-1)[0] < vorTagen(10)) throw new Info('EZB-Verlauf unlesbar');
    return jeTag(l);
  };
}
// Heutiger Kurs von der EZB, der Verlauf für Aktienkurse von Yahoo, der für Dividenden von der EZB
async function wechselkurse() {
  const x = await (await fetch(EZB, { signal: AbortSignal.timeout(20000) })).text(),
    heute = (c) => +(x.match(new RegExp(`currency=['"]${c}['"] rate=['"]([\\d.]+)`)) || [])[1],
    Tag = (x.match(/time=['"]([\d-]+)/) || [])[1];
  const ezb = await versuche('EZB-Verlauf', ezbVerlauf),
    neu = [];
  for (const c of ['USD', 'GBP']) {
    if (!(heute(c) > 0) || !Tag) throw new Info('Antwort unlesbar');
    const l = await versuche('Verlauf ' + c, () => verlauf(`EUR${c}=X`, c));
    const e = ezb && (await versuche('EZB-Verlauf ' + c, async () => ezb(c)));
    neu.push({
      fields: {
        Währung: c,
        'Kurs je Euro': heute(c),
        Tag,
        ...(l && { Verlauf: jeTag(l) }),
        ...(e && { 'EZB-Verlauf': e }),
      },
    });
  }
  await schreiben('Wechselkurse', neu, { performUpsert: { fieldsToMergeOn: ['Währung'] } });
  console.log('Wechselkurse eingetragen');
}

await start(['Aktien', aktien], ['Vergleich', indizes], ['Wechselkurse', wechselkurse]);
