// Testet den täglichen Kursabruf gegen nachgebaute Server
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

const TAG = 864e5,
  heute = new Date().toISOString().slice(0, 10);
async function lauf({ schluessel = 'geheim', kaputt = [] } = {}) {
  const geschrieben = {};
  const tabellen = {
    Aktien: [
      { Aktie: 'Geheimer Name', Symbol: 'AAA', Kurswährung: 'USD', Kurs: 100 },
      { Aktie: 'Ohne Kürzel' },
      { Aktie: 'Pfund', Symbol: 'BBB', Kurswährung: 'Pence', Kurs: 100 },
      { Aktie: 'Verkauft', 'Symbol früher': 'CCC', Kurswährung: 'USD' },
      { Aktie: 'Verschwunden', 'Symbol früher': 'DDD', Kurswährung: 'USD' },
      { Aktie: 'Einzelner Kurs', 'Symbol früher': 'EEE', Kurswährung: 'USD' },
      { Aktie: 'Schon da', 'Symbol früher': 'CCC', Kurswährung: 'USD', Tageskurse: '2024-01-01 1' },
    ],
    Vergleich: [{ Index: 'I', Symbol: 'III' }],
  };
  const server = http.createServer(async (q, a) => {
    const u = new URL(q.url, 'http://x'),
      ziel = decodeURIComponent(u.pathname.split('/').pop()),
      senden = (o, s = 200) => {
        a.statusCode = s;
        a.end(typeof o === 'string' ? o : JSON.stringify(o));
      };
    let b = '';
    for await (const c of q) b += c;
    if (u.pathname === '/ezb-alt')
      return kaputt.includes('EZB')
        ? senden('', 503)
        : senden(
            `<Cube><Cube time="${heute}"><Cube currency="USD" rate="1.07"/><Cube currency="GBP" rate="0.84123"/></Cube><Cube time="2020-01-02"><Cube currency="USD" rate="1.1193"/><Cube currency="GBP" rate="0.84828"/></Cube><Cube time="1999-01-04"><Cube currency="USD" rate="1.1789"/><Cube currency="GBP" rate="0.7111"/></Cube></Cube>`,
          );
    if (u.pathname === '/ezb')
      return senden(
        `<Cube time='${heute}'><Cube currency='USD' rate='1.07'/><Cube currency='GBP' rate='0.84'/></Cube>`,
      );
    if (u.pathname.startsWith('/yahoo/')) {
      if (kaputt.includes(ziel) || ziel === 'DDD') return senden({}, 404);
      const n = ziel === 'EEE' ? 3 : 900,
        currency = { AAA: 'USD', CCC: 'USD', EEE: 'USD', BBB: 'GBp', III: 'EUR', 'EURUSD=X': 'USD', 'EURGBP=X': 'GBP' }[
          ziel
        ],
        timestamp = Array.from({ length: n }, (_, i) => Math.floor((Date.now() - (n - 1 - i) * TAG) / 1000) - 7200);
      return senden({
        chart: {
          result: [
            {
              meta: { currency },
              timestamp,
              ...(ziel === 'CCC' && {
                events: {
                  splits: {
                    a: { date: timestamp[400], numerator: 1324, denominator: 1000 },
                    b: { date: timestamp[500], numerator: 4, denominator: 1 },
                  },
                },
              }),
              indicators: { quote: [{ close: timestamp.map((_, i) => (i === n - 2 ? null : 100 + i / 100)) }] },
            },
          ],
        },
      });
    }
    if (q.headers.authorization !== 'Bearer geheim') return senden({}, 401);
    if (q.method === 'PATCH') {
      (geschrieben[ziel] ??= []).push(...JSON.parse(b).records);
      return senden({ records: [] });
    }
    senden({ records: tabellen[ziel].map((fields, i) => ({ id: ziel + i, fields })) });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const w = `http://127.0.0.1:${server.address().port}/`;
  const p = spawn(process.execPath, ['kurse.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: {
      AIRTABLE_TOKEN: schluessel,
      AT_URL: w + 'at/',
      KURS_URL: w + 'yahoo/',
      EZB_URL: w + 'ezb',
      EZB_ALT_URL: w + 'ezb-alt',
      PAUSE: '1',
    },
  });
  let text = '';
  p.stdout.on('data', (d) => (text += d));
  p.stderr.on('data', (d) => (text += d));
  const code = await new Promise((r) => p.on('close', r));
  server.close();
  return { code, text, geschrieben };
}

test('Kursabruf trägt Kurse, Vorjahr, Jahresenden, Indizes und Wechselkurse ein', async () => {
  const { code, text, geschrieben: g } = await lauf();
  assert.equal(code, 0, text);
  const f = g.Aktien[0].fields;
  assert.equal(f.Kurs, 108.99);
  assert.ok(Math.abs(f.Vorjahreskurs - (108.99 - 3.65)) < 0.02, String(f.Vorjahreskurs));
  assert.match(f.Jahresendkurse, new RegExp(`^20\\d\\d: [\\d.]+(\\n20\\d\\d: [\\d.]+)*$`));
  assert.ok(!f.Jahresendkurse.includes(heute.slice(0, 4) + ':'));
  // jeder Handelstag einzeln, nur der Tag ohne Kurs fehlt
  assert.equal(g.Vergleich[0].fields.Kurse.split('\n').length, 899);
  // Verlauf der Aktie: erster Tag, dann ein Kurs je Werktag
  const [erster, ...k] = f.Tageskurse.split(' ');
  assert.match(erster, /^20\d\d-\d\d-\d\d$/);
  assert.ok(k.length >= 641 && k.length <= 644, String(k.length));
  assert.ok(k.every((x) => x === '-' || (+x >= 100 && +x < 109)) && k.filter((x) => x === '-').length <= 1);
  // Die verkaufte Aktie bekommt nur ihren Verlauf. Vor der Abspaltung gilt der Kurs von damals, beim echten Split bleibt er bereinigt.
  const alt = g.Aktien.find((z) => z.id === 'Aktien3').fields;
  assert.deepEqual(Object.keys(alt), ['Tageskurse']);
  assert.ok(Math.abs(alt.Tageskurse.split(' ')[1] - 132.4) < 0.1, alt.Tageskurse.slice(0, 40));
  assert.ok(+alt.Tageskurse.split(' ').at(-1) < 109);
  // Was es bei Yahoo nicht mehr gibt, wird nur erwähnt, was schon da ist, nicht neu geholt
  assert.match(text, /Zeile 5, früherer Verlauf: HTTP 404/);
  assert.match(text, /Zeile 6, früherer Verlauf: zu wenig Kurse/);
  assert.equal(g.Aktien.length, 3);
  assert.deepEqual(
    g.Wechselkurse.map((z) => [z.fields.Währung, z.fields['Kurs je Euro'], z.fields.Verlauf.includes(': ')]),
    [
      ['USD', 1.07, true],
      ['GBP', 0.84, true],
    ],
  );
  // EZB-Verlauf: ältester Tag zuerst, nichts vor dem Beginn, ungerundet
  assert.equal(g.Wechselkurse[1].fields['EZB-Verlauf'], `2020-01-02: 0.84828\n${heute}: 0.84123`);
  assert.doesNotMatch(text, /Geheim|AAA|108|geheim/);
});

test('Kursabruf: ein Ausfall stoppt den Rest nicht und fällt trotzdem auf', async () => {
  const { code, text, geschrieben: g } = await lauf({ kaputt: ['AAA', 'EURUSD=X'] });
  assert.equal(code, 1);
  assert.equal(g.Aktien.length, 2);
  assert.equal(g.Wechselkurse.length, 2);
  assert.match(text, /! Zeile 1: HTTP 404/);
});

test('Kursabruf: fehlt der EZB-Verlauf, kommen die heutigen Kurse trotzdem', async () => {
  const { code, geschrieben: g } = await lauf({ kaputt: ['EZB'] });
  assert.equal(code, 1);
  assert.equal(g.Wechselkurse.length, 2);
  assert.ok(g.Wechselkurse.every((z) => z.fields['Kurs je Euro'] > 0 && !('EZB-Verlauf' in z.fields)));
});

test('Kursabruf ohne oder mit falschem Schlüssel', async () => {
  assert.match((await lauf({ schluessel: '' })).text, /Es fehlt noch/);
  const { code, text } = await lauf({ schluessel: 'falsch' });
  assert.equal(code, 1);
  assert.match(text, /Airtable HTTP 401/);
});
