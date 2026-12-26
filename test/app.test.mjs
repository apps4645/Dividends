import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { app, lies, DATEN } from './laden.mjs';

const nah = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} statt ${b}`);
function mitDepot(heute) {
  const x = app(heute);
  x(
    `uebernimm(${JSON.stringify(DATEN)});K=[{id:'a',w:'DE1',s:100,k:30,g:10,d:'2025-01-01',art:'k'},{id:'b',w:'XX2',s:50,k:0,g:0,d:'2025-01-01',art:'k'},{id:'c',w:'GB3',s:100,k:3,g:0,d:'2025-01-01',art:'k'}]`,
  );
  return x;
}

test('Kurse und Dividenden werden in Euro umgerechnet', () => {
  const x = mitDepot();
  nah(x('WERTE.XX2.kurs'), 100);
  nah(x('WERTE.GB3.kurs'), 5);
  nah(x("termine('XX2')[0].dps"), 10);
  nah(x("termine('GB3')[0].dps"), 1);
  assert.equal(x("termine('XX2')[0].u"), '$');
  assert.equal(x('KURSE.tag'), '2026-06-12');
  assert.equal(x('KURSE.alt'), '2026-06-11');
});

test('Steuer: Pauschbetrag zuerst, dann 25 % mit Anrechnung der Quellensteuer und Soli', () => {
  const l = mitDepot()('alle().filter((z)=>z.pay<"2027")');
  assert.equal(l.map((z) => z.id).join(), 'DE1,GB3,XX2');
  nah(l[0].frei, 1000);
  nah(l[0].kest, 250);
  nah(l[0].soli, 13.75);
  nah(l[0].netto, 1736.25);
  nah(l[2].quelle, 75);
  nah(l[2].kest, 50);
  nah(l[2].netto, 500 - 75 - 50 - 2.75);
});

test('Teilfreistellung: bei Aktienfonds sind 30 % steuerfrei und verbrauchen keinen Pauschbetrag', () => {
  const x = mitDepot();
  x('WERTE.DE1.tf=.3');
  const z = x('alle()[0]');
  nah(z.teil, 600);
  nah(z.frei, 1000);
  nah(z.kest, 100);
  nah(z.netto, 2000 - 100 - 5.5);
  x('E.frei=5000');
  nah(x('alle()[0].frei'), 1400);
});

test('Kirchensteuer senkt die Kapitalertragsteuer', () => {
  const x = mitDepot();
  x('E.ki=.09');
  const z = x('alle()[0]');
  nah(z.kest, 1000 / 4.09);
  nah(z.kirche, (1000 / 4.09) * 0.09);
});

test('Bestand zählt nur Käufe vor dem Ex-Tag und zieht Verkäufe ab', () => {
  const x = mitDepot();
  x("K.push({id:'d',w:'DE1',s:40,k:60,g:0,d:'2026-05-04',art:'v'})");
  assert.equal(x("bestand('DE1','2026-05-04')"), 100);
  assert.equal(x("bestand('DE1')"), 60);
  nah(x("pos('DE1').c"), 3010 * 0.6);
});

test('Status richtet sich nach dem heutigen Tag', () => {
  assert.equal(mitDepot('2026-06-15')('alle().map((z)=>z.st).join()'), 'paid,ann,est,est');
  assert.equal(mitDepot('2026-08-01')('alle().map((z)=>z.st).join()'), 'paid,paid,est,est');
});

test('Übernahme streicht spätere Dividenden nur, wenn sie eingeschaltet ist', () => {
  const x = mitDepot();
  assert.equal(x("termine('GB3').length"), 2);
  x('E.ueb=true');
  assert.equal(x("termine('GB3').length"), 1);
});

test('Kacheln füllen die Fläche ohne Überlappung', () => {
  const x = mitDepot();
  const h = x("kacheln([50,30,12,5,2,1].map((v,i)=>({n:'A'+i,v,c:'#fff',z:'',f:(v)=>v+' €'})),400)");
  const k = [...h.matchAll(/left:([\d.e-]+)%;top:([\d.e-]+)%;width:([\d.]+)%;height:([\d.]+)%/g)].map((m) =>
    m.slice(1).map(Number),
  );
  assert.equal(k.length, 6);
  nah(k.reduce((a, q) => a + q[2] * q[3], 0) / 100, 100);
  for (const [i, a] of k.entries())
    for (const b of k.slice(i + 1))
      assert.ok(
        a[0] + a[2] <= b[0] + 0.01 ||
          b[0] + b[2] <= a[0] + 0.01 ||
          a[1] + a[3] <= b[1] + 0.01 ||
          b[1] + b[3] <= a[1] + 0.01,
      );
});

test('Transaktion: Airtable-Zeile und App-Eintrag passen in beide Richtungen', () => {
  const x = mitDepot();
  const k = x(
    "ausZeile({id:'rec1',fields:{Aktie:'muster ag',Art:'Verkauf',Datum:'2026-01-02','Stückzahl':5,'Kurs in Euro':12.5}})",
  );
  assert.equal(JSON.stringify([k.id, k.rid, k.w, k.s, k.k, k.art]), '["rec1","rec1","DE1",5,12.5,"v"]');
  const z = x("zuZeile({id:'x',w:'DE1',s:5,k:0,g:0,d:'2026-01-02',art:'k'})");
  assert.equal(z.Aktie, 'Muster AG');
  assert.equal(z['Kurs in Euro'], null);
  assert.equal(z.Art, 'Kauf');
  assert.equal(x("ausZeile({id:'r',fields:{Aktie:'Muster AG'}})"), null);
});

test('Alle Ansichten lassen sich in jedem Jahr zeichnen', () => {
  for (const heute of ['2026-06-15', '2027-01-02', '2029-03-01']) {
    const x = mitDepot(heute);
    for (const lay of ['kurs', 'kauf']) {
      x(`S.bezug='${lay}';farben()`);
      for (let j = 2024; j <= 2028; j++)
        for (const [t, a] of [
          ['start'],
          ['kalender'],
          ['depot'],
          ['ausblick'],
          ['analyse', 'd'],
          ['analyse', 'w'],
          ['wert'],
        ]) {
          const h = x(`S.jahr=${j};S.ana='${a}';S.wert='XX2';V.${t}(alle())`);
          assert.ok(!/NaN|undefined|Infinity/.test(h), `${heute} ${lay} ${t} ${a || ''} ${j}`);
        }
    }
  }
});

test('Versionsnummer ist überall gleich, und der Offline-Speicher kennt alle Dateien', () => {
  const v = JSON.parse(lies('version.json')).version;
  assert.match(lies('js/daten.js'), new RegExp(`const VERSION = '${v}'`));
  assert.match(lies('sw.js'), new RegExp(`const VERSION = '${v}'`));
  const html = lies('index.html'),
    sw = lies('sw.js');
  for (const o of ['js', 'css'])
    for (const d of readdirSync(new URL(`../${o}`, import.meta.url)))
      for (const t of [html, sw]) assert.ok(t.includes(`${o}/${d}`), `${o}/${d}`);
});

test('Total Return: Kursgewinn, Verkäufe und nur gezahlte Dividenden', () => {
  const x = mitDepot('2026-08-01');
  const a = x("ertrag('DE1','k')");
  nah(a.ein, 3010);
  nah(a.kurs, 5000 - 3010);
  nah(a.div, 2000);
  nah(a.pz, 3990 / 3010);
  x("K.push({id:'d',w:'DE1',s:40,k:60,g:5,d:'2026-06-01',art:'v'})");
  nah(x("ertrag('DE1','k').kurs"), 60 * 50 + 40 * 60 - 5 - 3010);
  assert.equal(x("ertrag('XX2','k')"), null);
  assert.equal(x("ertraege('k').ohne.join()"), 'Sample Inc');
});

test('Total Return in einem Jahr rechnet mit Vorjahreskurs und den letzten 12 Monaten', () => {
  const x = mitDepot('2026-08-01');
  const a = x("ertrag('DE1','j')");
  nah(a.ein, 4000);
  nah(a.ges, 1000 + 2000);
  assert.equal(x("ertrag('GB3','j')"), null);
  nah(mitDepot('2026-05-05')("ertrag('DE1','j').div"), 0);
});

test('Ganz verkaufte Werte zählen nicht zum Depot, behalten aber Dividenden und Ergebnis', () => {
  const x = mitDepot('2026-08-01');
  x("K.push({id:'v',w:'DE1',s:100,k:60,g:20,d:'2026-06-01',art:'v'})");
  assert.equal(x('aktiv().join()'), 'XX2,GB3');
  assert.equal(x('verkauft().join()'), 'DE1');
  const e = x("ertraege('v')");
  nah(e.ein, 3010);
  nah(e.kurs, 6000 - 20 - 3010);
  nah(e.div, 2000);
  assert.ok(!x("ertraege('k').l.some((q)=>q.id==='DE1')"));
  nah(x("pos('DE1').c"), 0);
});

test('Durchschnittskurs ohne, Kaufpreis mit Gebühren', () => {
  const x = mitDepot();
  nah(x("pos('DE1').o"), 3000);
  nah(x("pos('DE1').c"), 3010);
});

test('Rendite pro Jahr als interner Zinsfuß', () => {
  const x = app('2026-06-15');
  nah(x('zinsfuss([[0,-100],[365,110]])') * 100, 10);
  nah(x('zinsfuss([[0,-100],[365,10],[730,110]])') * 100, 10);
  assert.equal(x('zinsfuss([[0,100],[365,110]])'), null);
});

test('Gesamtrendite enthält Depot und verkaufte Werte, alte Dividenden nur dort', () => {
  const x = mitDepot('2026-08-01');
  x("K.push({id:'v',w:'GB3',s:100,k:6,g:0,d:'2026-07-20',art:'v'})");
  const g = x("ertraege('g')");
  assert.equal(
    g.l
      .map((e) => e.id)
      .sort()
      .join(),
    'DE1,GB3',
  );
  nah(g.ges, 3990 + 300 + 100);
  x(
    "WERTE.DE1.z.unshift(['2025-05-02','2025-05-05',10,'','€']);WERTE.DE1.z.unshift(['2023-05-02','2023-05-05',10,'','$']);K[0].d='2022-01-01'",
  );
  nah(x("alle().filter((z)=>z.pay<'2025').length"), 0);
  nah(x("ertrag('DE1','k').div"), 2000 + 1000 + 1000 / 1.0813);
});

test('Jahresendkurse: aus Airtable, im Dezember ersatzweise der Vorjahreskurs', () => {
  const x = app('2026-12-20'),
    d = structuredClone(DATEN);
  d.aktien[0].Jahresendkurse = '2024: 40.5\n2025: 45';
  d.aktien[1].Kurstag = '2026-12-18';
  d.aktien[1].Vorjahreskurs = 100;
  x(`uebernimm(${JSON.stringify(d)})`);
  nah(x('kursJahr(WERTE.DE1,2024)'), 40.5);
  nah(x('kursJahr(WERTE.DE1,2026)'), 50);
  nah(x('kursJahr(WERTE.XX2,2025)'), 80);
  assert.equal(x('kursJahr(WERTE.XX2,2024)'), 0);
});

test('Total Return netto rechnet mit den Dividenden nach Steuern', () => {
  const x = mitDepot('2026-08-01');
  const b = x("ertrag('DE1','k')");
  x('S.netto=true');
  const n = x("ertrag('DE1','k')");
  nah(b.div, 2000);
  nah(n.div, 1736.25);
  nah(n.kurs, b.kurs);
  nah(x("ertrag('DE1','j').div"), 1736.25);
});

test('Verkaufssteuer: zuerst gekauft gilt zuerst verkauft, Verluste zählen gegen Aktiengewinne', () => {
  const x = mitDepot('2026-08-01');
  x(
    "WERTE.DE1.z=[];WERTE.GB3.z=[];WERTE.XX2.z=[];K=[{id:'a',w:'DE1',s:100,k:30,g:10,d:'2023-01-02',art:'k'},{id:'b',w:'DE1',s:100,k:50,g:0,d:'2024-01-02',art:'k'},{id:'c',w:'GB3',s:1000,k:3,g:0,d:'2023-01-02',art:'k'},{id:'d',w:'GB3',s:1000,k:2,g:0,d:'2024-05-02',art:'v'},{id:'e',w:'DE1',s:150,k:60,g:20,d:'2025-03-03',art:'v'}]",
  );
  // 2024: 1.000 Verlust, 2025: 9.000 - 20 - 3.010 - 2.500 = 3.470 Gewinn, minus Verlust und 1.000 Pauschbetrag = 1.470
  const r = x('verkaufSteuern()');
  nah(r[0].gewinn, -1000);
  nah(r[0].steuer, 0);
  nah(r[1].gewinn, 3470);
  nah(r[1].steuer, 1470 * 0.26375);
  const b = x("ertrag('DE1','k').ges");
  assert.equal(x("ertrag('DE1','k').st"), 0);
  x('S.netto=true');
  nah(x("ertrag('DE1','k').ges"), b - 1470 * 0.26375);
  nah(x("ertraege('g').st"), 1470 * 0.26375);
  // Verlust später im selben Jahr holt Steuer zurück
  x("K.push({id:'f',w:'DE1',s:50,k:40,g:0,d:'2025-09-01',art:'v'})");
  nah(x('verkaufSteuern()[2].steuer'), -500 * 0.26375);
});
