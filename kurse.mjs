// Holt werktags Schlusskurse (Yahoo Finance) und Wechselkurse (EZB) und schreibt sie in die private Airtable-Base.
// Dieses Protokoll ist öffentlich: nie Namen, Kürzel oder Kurse ausgeben, nur Zeilennummern.
const BASIS = 'appM0aYNN0tbdqS6Y',
  KEY = process.env.AIRTABLE_TOKEN;
const AT = process.env.AT_URL || 'https://api.airtable.com/v0/',
  YF = process.env.KURS_URL || 'https://query1.finance.yahoo.com/v8/finance/chart/',
  EZB = process.env.EZB_URL || 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml',
  PAUSE = +(process.env.PAUSE || 1500);
const EINHEIT = { Pence: 'GBp', USD: 'USD', EUR: 'EUR' },
  warte = (ms) => new Promise((r) => setTimeout(r, ms)),
  vor = (t) => new Date(Date.now() - t * 864e5).toISOString().slice(0, 10);
class Info extends Error {}
if (!KEY) {
  console.log('Es fehlt noch das Secret AIRTABLE_TOKEN. Nichts zu tun.');
  process.exit(0);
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
const kurz = (e) => (e instanceof Info ? e.message : 'nicht erreichbar oder unlesbar'),
  rund = (x) => +x.toFixed(4);
async function kurs(z) {
  let a;
  for (let i = 0; i < 3; i++) {
    await warte(PAUSE);
    a = await fetch(YF + encodeURIComponent(z.Symbol) + '?range=1y&interval=1d', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(20000),
    });
    if (a.status !== 429) break;
    await warte(PAUSE * 10);
  }
  if (!a.ok) throw new Info('HTTP ' + a.status);
  const e = (await a.json()).chart?.result?.[0],
    c = e?.indicators?.quote?.[0]?.close || [];
  if (!EINHEIT[z['Kurswährung']] || e?.meta?.currency !== EINHEIT[z['Kurswährung']])
    throw new Info('Währung passt nicht');
  const d = (e.timestamp || [])
      .map((t, i) => ({ tag: new Date(t * 1000).toISOString().slice(0, 10), k: c[i] }))
      .filter((x) => x.k > 0),
    l = d.at(-1);
  if (!l || l.tag < vor(10)) throw new Info('kein aktueller Kurs');
  if (z.Kurs > 0 && Math.abs(l.k / z.Kurs - 1) > 0.4) throw new Info('Sprung über 40 %, bitte prüfen');
  const f = { Kurs: rund(l.k), Kurstag: l.tag };
  if (d[0].tag <= vor(350)) f.Vorjahreskurs = rund(d[0].k);
  return f;
}
// Letzter Kurs jedes abgeschlossenen Jahres seit 2019, eine Zeile je Jahr
const VORJAHR = new Date().getUTCFullYear() - 1;
async function jahresenden(z) {
  await warte(PAUSE);
  const a = await fetch(YF + encodeURIComponent(z.Symbol) + '?range=10y&interval=1mo', {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(20000),
  });
  if (!a.ok) throw new Info('Jahresenden HTTP ' + a.status);
  const e = (await a.json()).chart?.result?.[0],
    c = e?.indicators?.quote?.[0]?.close || [],
    l = [];
  if (e?.meta?.currency !== EINHEIT[z['Kurswährung']]) throw new Info('Währung passt nicht');
  (e.timestamp || []).forEach((t, i) => {
    // halber Monat dazu, damit Zeitzonen den Monatsanfang nicht verschieben
    const d = new Date(t * 1000 + 10 * 864e5);
    if (d.getUTCMonth() === 11 && d.getUTCFullYear() >= 2019 && d.getUTCFullYear() <= VORJAHR && c[i] > 0)
      l.push(`${d.getUTCFullYear()}: ${rund(c[i])}`);
  });
  return l.join('\n');
}
async function wochen(symbol) {
  await warte(PAUSE);
  const a = await fetch(YF + encodeURIComponent(symbol) + '?range=10y&interval=1d', {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(20000),
  });
  if (!a.ok) throw new Info('HTTP ' + a.status);
  const e = (await a.json()).chart?.result?.[0],
    c = e?.indicators?.quote?.[0]?.close || [],
    w = new Map();
  if (e?.meta?.currency !== 'EUR') throw new Info('Währung passt nicht');
  (e.timestamp || []).forEach((t, i) => {
    const tag = new Date(t * 1000).toISOString().slice(0, 10);
    // Tag 4 nach 1970 war ein Montag, so beginnt jede Woche am Montag
    if (tag >= '2018-12-24' && c[i] > 0) w.set(Math.floor((t / 86400 - 4) / 7), [tag, rund(c[i])]);
  });
  const l = [...w.values()];
  if (l.length < 100 || l.at(-1)[0] < vor(10)) throw new Info('kein aktueller Kurs');
  return { Kurse: l.map((x) => x.join(': ')).join('\n'), Kurstag: l.at(-1)[0] };
}
try {
  const zeilen = [];
  let off = '';
  do {
    const d = await at('Aktien?pageSize=100' + (off ? '&offset=' + encodeURIComponent(off) : ''));
    zeilen.push(...d.records);
    off = d.offset || '';
  } while (off);
  const neu = [];
  let n = 0;
  for (const [i, z] of zeilen.entries()) {
    if (!z.fields.Symbol) continue;
    n++;
    try {
      const f = await kurs(z.fields);
      neu.push({ id: z.id, fields: f });
      if (!String(z.fields.Jahresendkurse || '').includes(VORJAHR + ':')) {
        const j = await jahresenden(z.fields);
        if (j) f.Jahresendkurse = j;
      }
    } catch (e) {
      console.log(`! Zeile ${i + 1}: ${kurz(e)}`);
    }
  }
  for (let i = 0; i < neu.length; i += 10)
    await at('Aktien', { method: 'PATCH', body: JSON.stringify({ records: neu.slice(i, i + 10) }) });
  console.log(`${neu.length} von ${n} Kursen eingetragen`);
  // Indizes zum Vergleich: ein Schlusskurs je Woche seit 2019
  try {
    const l = (await at('Vergleich?pageSize=100')).records.filter((z) => z.fields.Symbol);
    const v = [];
    for (const [i, z] of l.entries())
      try {
        v.push({ id: z.id, fields: await wochen(z.fields.Symbol) });
      } catch (e) {
        console.log(`! Vergleich ${i + 1}: ${kurz(e)}`);
      }
    if (v.length) await at('Vergleich', { method: 'PATCH', body: JSON.stringify({ records: v }) });
    console.log(`${v.length} von ${l.length} Vergleichen eingetragen`);
  } catch (e) {
    console.log('! Vergleich: ' + kurz(e));
  }
  try {
    const x = await (await fetch(EZB, { signal: AbortSignal.timeout(20000) })).text(),
      r = (c) => +(x.match(new RegExp(`currency=['"]${c}['"] rate=['"]([\\d.]+)`)) || [])[1],
      tag = (x.match(/time=['"]([\d-]+)/) || [])[1];
    if (!(r('USD') > 0 && r('GBP') > 0 && tag)) throw new Info('Antwort unlesbar');
    await at('Wechselkurse', {
      method: 'PATCH',
      body: JSON.stringify({
        performUpsert: { fieldsToMergeOn: ['Währung'] },
        records: ['USD', 'GBP'].map((c) => ({ fields: { Währung: c, 'Kurs je Euro': r(c), Tag: tag } })),
      }),
    });
    console.log('Wechselkurse eingetragen');
  } catch (e) {
    console.log('! Wechselkurse: ' + kurz(e));
  }
  if (n && !neu.length) process.exit(1);
} catch (e) {
  console.log('! ' + kurz(e));
  process.exit(1);
}
