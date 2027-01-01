// Testet den täglichen News-Abruf gegen nachgebaute Server
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

const vor = (n) => new Date(Date.now() - n * 864e5).toUTCString();
const punkt = (titel, tage = 1, quelle = 'Blatt') =>
  `<item><title>${titel} - ${quelle}</title><link>https://news.example/${encodeURIComponent(titel)}</link><pubDate>${vor(tage)}</pubDate><source url="https://x.example">${quelle}</source></item>`;
const FEED = [
  punkt('Geheim AG erhöht die Dividende deutlich', 2),
  punkt('Geheim AG erhöht Dividende sehr deutlich', 1, 'Anderes Blatt'),
  punkt('Geheim AG: Aktie steigt am Montag'),
  punkt('Geheim AG: Aktie fällt nach &quot;schwacher&quot; Prognose', 3),
  punkt('Hätte man in Geheim AG investiert, so viel Gewinn gäbe es'),
  punkt('Anlage LLC kauft 100 shares der Geheim AG'),
  punkt('Andere Firma meldet Quartal'),
  punkt('Geheimnisse der Quartalszahlen'),
  punkt('Geheim AG baut ein Werk &amp; stellt ein', 40),
  punkt('Geheim AG baut ein neues Werk &amp; stellt Leute ein', 5),
].join('');

// status gilt für die ersten „mal“ Anfragen, danach antwortet Google normal
async function lauf(status = 200, mal = Infinity) {
  const geschrieben = [],
    fragen = [];
  const tabellen = {
    Aktien: [
      { Aktie: 'Geheim AG', ISIN: 'DE1' },
      { Aktie: 'Verkauft SE', ISIN: 'DE2' },
      { Aktie: 'Ohne News', ISIN: 'DE3', 'News-Suche': '-' },
    ],
    Transaktionen: [
      { Aktie: 'Geheim AG', Stückzahl: 5, Art: 'Kauf' },
      { Aktie: 'Verkauft SE', ISIN: 'DE2', Stückzahl: 5, Art: 'Kauf' },
      { Aktie: 'Verkauft SE', Stückzahl: 5, Art: 'Verkauf' },
      { Aktie: 'Ohne News', ISIN: 'DE3', Stückzahl: 5, Art: 'Kauf' },
    ],
  };
  const server = http.createServer(async (q, a) => {
    const u = new URL(q.url, 'http://x'),
      ziel = decodeURIComponent(u.pathname.split('/').pop());
    let b = '';
    for await (const c of q) b += c;
    if (u.pathname === '/news') {
      fragen.push(u.searchParams.get('q'));
      a.statusCode = fragen.length <= mal ? status : 200;
      return a.end(`<rss><channel>${FEED}</channel></rss>`);
    }
    if (q.method === 'PATCH') {
      geschrieben.push(...JSON.parse(b).records);
      return a.end('{}');
    }
    a.end(JSON.stringify({ records: tabellen[ziel].map((fields, i) => ({ id: ziel + i, fields })) }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const w = `http://127.0.0.1:${server.address().port}/`;
  const p = spawn(process.execPath, ['news.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: { AIRTABLE_TOKEN: 'x', AT_URL: w + 'at/', NEWS_URL: w + 'news', PAUSE: '1' },
  });
  let aus = '';
  p.stdout.on('data', (d) => (aus += d));
  p.stderr.on('data', (d) => (aus += d));
  const code = await new Promise((r) => p.on('close', r));
  server.close();
  return { geschrieben, fragen, aus, code };
}

test('News: nur Aktien im Depot, ohne Doppelte, Werbung und reine Kursmeldungen', async () => {
  const { geschrieben, fragen, aus, code } = await lauf();
  assert.equal(code, 0, aus);
  assert.deepEqual(
    geschrieben.map((z) => z.fields.ISIN),
    ['DE1'],
  );
  const l = geschrieben[0].fields.Meldungen.split('\n').map((x) => x.split('\t'));
  assert.deepEqual(
    l.map((x) => [x[1], x[3]]),
    [
      ['Dividende', 'Geheim AG erhöht Dividende sehr deutlich'],
      ['Prognose', 'Geheim AG: Aktie fällt nach "schwacher" Prognose'],
      ['', 'Geheim AG baut ein neues Werk & stellt Leute ein'],
    ],
  );
  assert.ok(fragen.every((q) => q.includes('"Geheim AG"')));
  // das Protokoll ist öffentlich
  assert.ok(!aus.includes('Geheim'));
});

test('News: antwortet Google nicht, bleiben die alten Meldungen stehen', async () => {
  const { geschrieben, aus, code } = await lauf(503);
  assert.equal(code, 1);
  assert.equal(geschrieben.length, 0);
  assert.ok(!aus.includes('Geheim'));
});

test('News: bei zu vielen Anfragen wartet der Abruf und versucht es noch einmal', async () => {
  const kurz = await lauf(429, 2);
  assert.equal(kurz.code, 0, kurz.aus);
  assert.equal(kurz.geschrieben.length, 1);
  // bleibt Google dabei, hört er auf und meldet es
  const lang = await lauf(429);
  assert.equal(lang.code, 1);
  assert.equal(lang.fragen.length, 4);
  assert.equal(lang.geschrieben.length, 0);
  assert.ok(!lang.aus.includes('Geheim'));
});
