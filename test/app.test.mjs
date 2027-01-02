import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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
  assert.equal(x('kurstage().neu'), '2026-06-12');
  assert.equal(x('kurstage().alt'), '2026-06-11');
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
  nah(x("pos('DE1').c"), 3000 * 0.6);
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
  // die beiden kleinsten stehen zusammen unter „Weitere“, jede Kachel zeigt ihren Betrag
  assert.equal(k.length, 5);
  assert.deepEqual([...h.matchAll(/">(\d+ €)<\/b>/g)].map((m) => m[1]).sort(), ['12 €', '3 €', '30 €', '5 €', '50 €']);
  assert.equal(x('RESTE[0].klein.map((q)=>q.n).join()'), 'A4,A5');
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
  nah(a.ein, 3000);
  nah(a.kurs, 5000 - 3000);
  nah(a.div, 2000);
  nah(a.pz, 4000 / 3000);
  x("K.push({id:'d',w:'DE1',s:40,k:60,g:5,d:'2026-06-01',art:'v'})");
  nah(x("ertrag('DE1','k').kurs"), 60 * 50 + 40 * 60 - 3000);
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
  nah(e.ein, 3000);
  nah(e.kurs, 6000 - 3000);
  nah(e.div, 2000);
  assert.ok(!x("ertraege('k').l.some((q)=>q.id==='DE1')"));
  nah(x("pos('DE1').c"), 0);
});

test('Durchschnittskurs und Kaufwert ohne Gebühren', () => {
  const x = mitDepot();
  nah(x("pos('DE1').c"), 3000);
});

test('Rendite pro Jahr als interner Zinsfuß', () => {
  const x = app('2026-06-15');
  nah(x('zinsfuss([[0,-100],[365,110]])') * 100, 10);
  nah(x('zinsfuss([[0,-100],[365,10],[730,110]])') * 100, 10);
  assert.equal(x('zinsfuss([[0,100],[365,110]])'), null);
});

test('Gesamtrendite enthält Depot und verkaufte Werte, auch alte Dividenden', () => {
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
  nah(g.ges, 4000 + 300 + 100);
  x(
    "WERTE.DE1.z.unshift(['2025-05-02','2025-05-05',10,'','€']);WERTE.DE1.z.unshift(['2023-05-02','2023-05-05',10,'','$']);K[0].d='2022-01-01'",
  );
  x("FX_ALT={$:verlauf('2023-05-01: 1.0\\n2023-05-05: 1.0813\\n2025-01-01: 1.2')}");
  nah(x("ertrag('DE1','k').div"), 2000 + 1000 + 1000 / 1.0);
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
  const r = x('verkaufSteuern(alle())');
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
  nah(x('verkaufSteuern(alle())[2].steuer'), -500 * 0.26375);
});

test('Gedachter Verkauf: Steuer auf den Kursgewinn geht von der Rendite ab, das Depot bleibt gleich', () => {
  const x = mitDepot('2026-08-01');
  x('S.netto=true');
  const k = x("ertrag('DE1','k')"),
    vorher = x('JSON.stringify(K)');
  let p = x("probeVerkauf('DE1')");
  // 100 Stück zu 50 Euro, gekauft für 3.000 plus 10 Gebühr. Den Pauschbetrag hat die Dividende im Mai schon verbraucht.
  nah(p.erloes, 5000);
  nah(p.gewinn, 1990);
  nah(p.steuer, 1990 * 0.26375);
  nah(p.ges, 2000 + 1736.25 - 1990 * 0.26375);
  nah(p.pz * 3000, p.ges);
  // Zins pro Jahr: mit ihm verzinst heben sich Kauf, Dividende und Auszahlung auf
  const t = (tag) => x(`TAG('${tag}')`),
    ab = (tag) => (1 + p.pa) ** (-(t(tag) - t('2025-01-01')) / 365);
  nah(-3000 + 1736.25 * ab('2026-05-06') + (5000 - p.steuer) * ab('2026-08-01'), 0);
  assert.ok(p.pa < x("proJahr(['DE1'])"));
  // die bisherige Rechnung und die Käufe bleiben unberührt
  assert.deepEqual(x("ertrag('DE1','k')"), k);
  assert.equal(x('JSON.stringify(K)'), vorher);
  // dieselbe Steuer wie beim Umschichten
  nah(p.steuer, x("planRechnung({geld:0,l:[{id:'p',w:'DE1',s:100,art:'v'}]}).steuer"));
  // vom Pauschbetrag zählt, was die 2.600 Euro Dividenden des Jahres übrig lassen
  x('E.frei=3000');
  nah(x("probeVerkauf('DE1').steuer"), 1590 * 0.26375);
  x('E.frei=1000');
  // ein früherer Verlust im selben Jahr mindert die Steuer
  x(
    "K.push({id:'l1',w:'GB3',s:100,k:15,g:0,d:'2025-02-01',art:'k'},{id:'l2',w:'GB3',s:200,k:4,g:0,d:'2026-07-01',art:'v'})",
  );
  nah(x("probeVerkauf('DE1').steuer"), 990 * 0.26375);
});

test('Gedachter Verkauf steht nur netto und nur bei Aktien im Depot auf der Seite', () => {
  const x = mitDepot('2026-08-01'),
    seite = (id) => x(`S.wert='${id}';V.wert(alle())`),
    da = /Wenn du heute alles verkaufst/;
  x('S.netto=false');
  assert.doesNotMatch(seite('DE1'), da);
  x('S.netto=true');
  assert.match(
    seite('DE1'),
    /Wenn du heute alles verkaufst.*Kaufwert.*3\.000,00.*Verkaufswert heute.*5\.000,00.*Auszahlung nach Steuern.*4\.475,14.*Kursgewinn.*\+66,7.*\+2\.000,00.*Gezahlte Dividenden netto.*\+57,9.*\+1\.736,25.*Steuern auf diesen Verkauf.*− 17,5.*− 524,86.*Zusammen.*\+3\.211,39.*Gesamtrendite.*\+107,0.*Rendite pro Jahr/s,
  );
  // Kaufkurs fehlt
  assert.doesNotMatch(seite('XX2'), da);
  // Verlust: keine Steuer
  x('K[0].k=80');
  assert.match(
    seite('DE1'),
    /Kursverlust.*− 3\.000,00.*Steuern auf diesen Verkauf<br><span class="mu">0,0\u00a0%<\/span><\/span><span>0,00.*Bei einem Verlust fällt keine Steuer an/s,
  );
  // Kurs fehlt oder alles verkauft
  x('K[0].k=30;WERTE.DE1.kurs=0');
  assert.equal(x("probeVerkauf('DE1')"), null);
  x("WERTE.DE1.kurs=50;K.push({id:'v',w:'DE1',s:100,k:40,g:0,d:'2026-06-01',art:'v'})");
  assert.doesNotMatch(seite('DE1'), da);
});

test('Gedachter Verkauf nimmt noch vorhandene Abspaltungen mit', () => {
  const x = mitDepot('2026-08-01');
  x(
    "WERTE.GB3.von='DE1';WERTE.GB3.z=[];K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'},{id:'c',w:'GB3',s:50,k:0,g:0,d:'2025-06-01',art:'k'}];S.netto=true;S.wert='DE1'",
  );
  // 2.000 Gewinn der Aktie und 250 aus der Abspaltung
  nah(x("probeVerkauf('DE1').erloes"), 5250);
  nah(x("probeVerkauf('DE1').steuer"), 2250 * 0.26375);
  assert.match(x('V.wert(alle())'), /Mitverkauft: Probe plc\./);
  assert.match(x('V.wert(alle())').split('alles verkaufst')[1], /Kursgewinn.*2\.000,00.*Abspaltung Probe plc.*250,00/s);
  // schon früher ein Teil verkauft: Erlös und Steuer stehen getrennt vom gedachten Verkauf
  x("K.push({id:'v',w:'DE1',s:50,k:40,g:0,d:'2026-07-01',art:'v'})");
  assert.match(
    x('V.wert(alle())').split('alles verkaufst')[1],
    /Schon früher verkauft.*2\.000,00.*Verkaufswert heute.*2\.750,00.*Steuern auf frühere Verkäufe.*Steuern auf diesen Verkauf.*Zusammen/s,
  );
});

test('Vergleich mit dem Index: gleiche Einzahlungen und Entnahmen', () => {
  const x = app('2026-08-01'),
    d = structuredClone(DATEN);
  d.vgl = [
    {
      Index: 'Testindex',
      ETF: 'Test-ETF',
      Kurse: '2024-12-31: 100\n2025-08-01: 110\n2026-01-01: 125\n2026-07-31: 150',
    },
    { Index: 'Zu kurz', Kurse: '2026-01-01: 1\n2026-07-31: 2' },
    { Index: 'Leer' },
  ];
  x(
    `uebernimm(${JSON.stringify(d)});K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2024-12-31',art:'k'},{id:'b',w:'DE1',s:50,k:40,g:0,d:'2026-01-01',art:'v'}];WERTE.DE1.z=[]`,
  );
  const [ich, i, ...mehr] = x("indexVergleich('g')");
  assert.equal(mehr.length, 0);
  // 3.000 Euro eigenes Geld werden im Index zu 4.500. Der Verkauf im Depot ist keine Entnahme, sein Erlös wartet auf den nächsten Kauf.
  nah(ich.eigen, 3000);
  nah(ich.topf, 2000);
  nah(ich.v, 50 * 50 + 2000);
  nah(i.v, 4500);
  nah(i.ges, 1500);
  // ein Jahr bis zum letzten Indexkurs: 4.000 Euro am Anfang
  nah(x("indexVergleich('j')")[1].v, (4000 * 150) / x("standAm(INDEX[0].l,TAG('2025-07-31'))"));
  // ein Kauf aus dem Erlös ist kein neues Geld, erst was darüber hinausgeht
  x("K.push({id:'c',w:'DE1',s:50,k:45,g:0,d:'2026-03-02',art:'k'})");
  nah(x("indexVergleich('g')")[0].eigen, 3250);
  // steckt das Depot selbst im Index, kommt mit beiden Methoden dieselbe Rendite heraus
  x('K=[K[0]];WERTE.DE1.kurs=45');
  const [a, b] = x("indexVergleich('g')");
  nah(a.geld, b.geld);
  nah(a.geld, x("proJahr(['DE1'])"));
  nah(a.zeit, Math.pow(1.5, 365 / x("TAG('2026-08-01')-TAG('2024-12-31')")) - 1);
  assert.ok(x("S.ana='w';V.analyse(alle())").includes('Testindex'));
});

test('Wechselkurse: gezahlte Dividenden zum Kurs vor dem Zahltag oder zu dem der Bank, künftige zum heutigen', () => {
  const x = app('2026-09-02'),
    d = structuredClone(DATEN);
  d.fx[0].Verlauf = '2025-09-01: 1.1\n2025-12-31: 1.6\n2026-09-01: 2\n2026-09-08: 1.25';
  d.aktien[1].Vorjahreskurs = 110;
  d.aktien[1].Kurstag = '2026-09-01';
  d.aktien[1].Jahresendkurse = '2025: 160';
  x(`uebernimm(${JSON.stringify(d)})`);
  const [tag, p] = x("(([t]) => [t.pay, t.p])(termine('XX2'))"),
    vor = new Date(Date.parse(tag) - 864e5).toISOString().slice(0, 10);
  // am Zahltag springt der Kurs, es zählt der vom Tag davor
  {
    const e = structuredClone(d);
    e.fx[0].Verlauf = `2025-09-01: 1.1\n${vor}: 2\n${tag}: 4\n2026-09-08: 1.25`;
    x(`uebernimm(${JSON.stringify(e)})`);
    nah(x("termine('XX2')[0].dps"), p / 2);
    // der Kurs der Bank geht vor
    e.div.find((z) => z.Zahltag === tag && z['Währung'] === 'USD').Bankkurs = 2.5;
    x(`uebernimm(${JSON.stringify(e)})`);
    nah(x("termine('XX2')[0].dps"), p / 2.5);
  }
  nah(x("zahlKurs('2026-09-01', 'Pence', 0.8)"), 1 / 80);
  // Zahltag am Montag: es zählt der Kurs vom Freitag
  x("FX_ALT={$:verlauf('2026-08-27: 3\\n2026-08-28: 2\\n2026-08-31: 5\\n2026-09-01: 7')}");
  nah(x("zahlKurs('2026-08-31', '$')"), 1 / 2);
  nah(x("zahlKurs('2026-09-02', '$')"), x('FX.$'));
  // EZB-Kurs vom Vortag plus Aufschlag geht vor, auch am Zahltag selbst, aber nicht für künftige Zahlungen oder bei altem Verlauf
  x("FX_BANK={$:{l:verlauf('2026-08-28: 1.2\\n2026-08-31: 1.3\\n2026-09-01: 1.4'),auf:0.002}}");
  nah(x("zahlKurs('2026-08-31', '$')"), 1 / 1.202);
  nah(x("zahlKurs('2026-09-01', '$')"), 1 / 1.302);
  nah(x("zahlKurs('2026-09-02', '$')"), 1 / 1.402);
  nah(x("zahlKurs('2026-09-01', '$', 2.5)"), 1 / 2.5);
  nah(x("zahlKurs('2026-09-03', '$')"), x('FX.$'));
  x("FX_BANK={$:{l:verlauf('2026-08-03: 1.2'),auf:0.002}}");
  nah(x("zahlKurs('2026-08-31', '$')"), 1 / 2);
  nah(x("zahlKurs('2026-09-01', '€', 3)"), 1);
  x(`uebernimm(${JSON.stringify(d)})`);
  nah(x("inEuro('2027-01-01','$')"), 1 / 1.25);
  nah(x("inEuro('2024-01-01','$')"), 1 / 1.1);
  nah(x("inEuro('2024-01-01','€')"), 1);
  nah(x('WERTE.XX2.alt'), 100);
  nah(x('WERTE.XX2.je[2025]'), 100);
});

test('Jahresauswahl wandert mit, solange es Dividenden gibt', () => {
  const jahre = (heute, letztes) => {
    const d = structuredClone(DATEN);
    d.div.push({ ...d.div[0], 'Ex-Tag': letztes + '-05-04', Zahltag: letztes + '-05-06' });
    const x = app(heute);
    x(`uebernimm(${JSON.stringify(d)})`);
    return x('JAHRE().join()');
  };
  assert.equal(jahre('2026-06-15', 2030), '2026,2027,2028');
  assert.equal(jahre('2026-06-15', 2019), '2019,2020,2021,2022,2023,2024,2025,2026,2027');
  assert.equal(jahre('2029-06-15', 2020), '2020,2021,2022,2023,2024,2025,2026,2027,2028,2029');
});

test('Es lässt sich nie mehr verkaufen, als da war', () => {
  const x = mitDepot();
  assert.equal(x("zuVielVerkauft(K,'DE1')"), undefined);
  assert.equal(x("zuVielVerkauft([...K,{w:'DE1',s:100,d:'2025-01-01',art:'v'}],'DE1')"), undefined);
  assert.equal(x("zuVielVerkauft([...K,{w:'DE1',s:100.5,d:'2025-03-01',art:'v'}],'DE1')"), '2025-03-01');
  assert.equal(x("zuVielVerkauft([{w:'DE1',s:1,d:'2025-03-01',art:'v'},...K.slice(1)],'DE1')"), '2025-03-01');
});

test('Zwei Zahlungen am selben Tag bleiben getrennt', () => {
  const x = mitDepot('2026-08-01');
  x("WERTE.DE1.z.push(['2026-05-04','2026-05-06',5,'','€'])");
  const t = x("S.tab='wert';S.wert='DE1';S.jahr=2026;V.wert(alle())");
  assert.ok(t.includes('2.000,00\u00a0€') && t.includes('500,00\u00a0€'));
});

test('Texte aus Airtable können keinen Code einschleusen', () => {
  const x = app(),
    boese = '"><img src=x onerror=alert(1)>',
    d = structuredClone(DATEN);
  for (const a of d.aktien)
    for (const f of [
      'Aktie',
      'ISIN',
      'WKN',
      'Branche',
      'Hinweis',
      'Auffällig',
      'Angebotstext',
      'Gewinnart',
      'Gewinn je Jahr',
      'Geschäft',
      'Größe',
      'Umsatzquellen',
      'Profilquelle',
    ])
      a[f] = (a[f] || '') + (f === 'Auffällig' ? '\n2026: ' + boese + '\n' : '') + boese;
  d.div.forEach((z, i) => (z.Aktie = d.aktien[i % 3].Aktie));
  d.news = [{ ISIN: 'DE1', Meldungen: `2026-06-10\t${boese}\t${boese}\t${boese}\thttps://x.example/${boese}` }];
  d.vgl = [{ Index: boese, ETF: boese, Kurse: '2024-12-31: 1\n2026-06-12: 2' }];
  x(`uebernimm(${JSON.stringify(d)});K=Object.keys(WERTE).map((w,i)=>({id:w+i,w,s:9,k:3,g:0,d:'2025-01-01',art:'k'}))`);
  const html = x(`(() => {
    const o = [], el = { style: {}, focus() {}, showModal() {}, open: true };
    document.querySelector = () => el;
    for (const t of ['start','kalender','depot','analyse','ausblick','news']) o.push(V[t](alle()));
    for (const k of ['kgv','ren','aus','ver']) { S.ana = 'w'; S.kz = k; o.push(V.analyse(alle())); }
    for (const w of ids()) { S.wert = w; o.push(V.wert(alle())); }
    RESTE = [{ n: 'Weitere', v: 1, f: eur, klein: ids().map((i) => ({ n: WERTE[i].n, v: 1, c: farbe(i), z: 'data-a="det"' })) }];
    for (const [k] of DASH) { S.dash = k; o.push(V.dash(alle())); }
    for (const f of Object.keys(FENSTER)) for (const w of f === 'wu' ? URSACHEN.map(([k]) => k) : ['mo','bis','yr','wy','mon'].includes(f) ? ['5'] : f === 'dg' || f === 'pg' ? ids().map((i) => WERTE[i].b) : f === 'rest' ? ['0'] : ['trg','trp','vgl','ren','vj','top'].includes(f) ? [''] : ids()) { detail(f + '|' + w); o.push(el.innerHTML); }
    return o.join('');
  })()`);
  assert.ok(html.length > 20000);
  assert.ok(!html.includes('<img'), html.slice(html.indexOf('<img') - 200, html.indexOf('<img') + 40));
});

test('Aktienseite: aktueller Kurs im Depot, Verkaufskurs nach dem Verkauf', () => {
  const x = mitDepot('2026-08-01');
  const seite = () => x("S.tab='wert';S.wert='DE1';V.wert(alle())");
  assert.match(seite(), /Kaufwert<b>3\.000,00\u00a0€<\/b>/);
  assert.match(seite(), /Aktueller Kurs<b>50,00\u00a0€<\/b><span class="mu">vom 12\. Jun/);
  x(
    "K.push({id:'v1',w:'DE1',s:50,k:60,g:0,d:'2026-06-01',art:'v'},{id:'v2',w:'DE1',s:50,k:40,g:0,d:'2026-06-02',art:'v'})",
  );
  assert.match(seite(), /Ø Verkaufskurs<b>50,00\u00a0€/);
  assert.match(seite(), /Kaufwert<b>3\.000,00\u00a0€<\/b><span class="mu">100 Stück/);
  assert.match(seite(), /Verkaufswert<b>5\.000,00\u00a0€<\/b><span class="mu">\+66,7\u00a0% gegenüber/);
  assert.ok(!seite().includes('Aktueller Kurs'));
  // ein anderer heutiger Kurs ändert am Ergebnis nichts mehr
  const vorher = x("ertrag('DE1','k').ges");
  x('WERTE.DE1.kurs=999');
  nah(x("ertrag('DE1','k').ges"), vorher);
});

test('Unvollständige Jahre zeigen keine falsche Dividendenrendite', () => {
  const x = mitDepot('2026-08-01');
  x(
    "WERTE.DE1.z=[['2023-08-01','2023-08-03',5,'','€'],['2024-02-01','2024-02-03',5,'','€'],['2024-08-01','2024-08-03',5,'','€']]",
  );
  assert.equal(x("[2022,2023,2024,2025].map((j)=>jahrKomplett('DE1',j)).join()"), 'false,false,true,true');
  x("WERTE.DE1.z.unshift(['2023-02-01','2023-02-03',5,'','€'])");
  assert.equal(x("jahrKomplett('DE1',2023)"), true);
});

test('Firmenprofil: Anteile aus Zeilen, Quelle nur als sichere Adresse', () => {
  const x = app(),
    d = structuredClone(DATEN);
  Object.assign(d.aktien[0], {
    Geschäft: 'Baut Häuser.',
    Geschäftsmodell: 'Verkauft Wohnungen.\nVermietet <Büros>.',
    Größe: 'Umsatz 2025: 3 Mrd. €',
    Umsatzquellen: 'Umsatz 2025\nNeubau (Wohnen: Stadt): 60,5 %\nUmbau: 39,5 %',
    Profilquelle: 'https://example.com/a',
  });
  d.aktien[1].Profilquelle = 'javascript:alert(1)';
  d.aktien[1].Geschäft = 'Handelt.';
  x(`uebernimm(${JSON.stringify(d)})`);
  assert.equal(
    x("WERTE.DE1.profil.anteile.map((q)=>q.n+'='+q.v).join('|')"),
    'Neubau (Wohnen: Stadt)=0.605|Umbau=0.395',
  );
  const fenster = (id) => x(`FENSTER.firma('${id}').inhalt`);
  assert.ok(fenster('DE1').includes('href="https:'));
  assert.ok(fenster('DE1').includes('<p>Verkauft Wohnungen.</p><p>Vermietet &#60;Büros&#62;.</p>'));
  assert.ok(!fenster('XX2').includes('href'));
  // der i-Knopf steht nur bei Aktien mit Profil, die Texte selbst nie zwischen den Zahlen
  x("K=[{id:'a',w:'DE1',s:1,k:1,g:0,d:'2025-01-01',art:'k'},{id:'b',w:'GB3',s:1,k:1,g:0,d:'2025-01-01',art:'k'}]");
  const seite = (id) => x(`S.wert='${id}';V.wert(alle())`);
  assert.ok(seite('DE1').includes('firma|DE1'));
  assert.ok(!seite('DE1').includes('Baut Häuser'));
  assert.ok(!seite('GB3').includes('firma|'));
});

test('Ein Jahr zurück: Schalttag und veraltete Indexkurse', () => {
  const x = app('2028-02-29');
  assert.equal(x("vorEinemJahr('2028-02-29')"), '2027-02-28');
  assert.equal(x("vorEinemJahr('2027-03-01')"), '2026-03-01');
  const d = structuredClone(DATEN);
  d.vgl = [{ Index: 'Alt', Kurse: '2024-12-31: 100\n2025-07-31: 120\n2026-07-31: 150' }];
  x(`uebernimm(${JSON.stringify(d)});K=[{id:'a',w:'DE1',s:1,k:30,g:0,d:'2025-01-01',art:'k'}]`);
  // auch lange nach dem letzten Kurs steht hier ein ganzes Jahr und nicht 0 %
  nah(x("indexVergleich('j')")[1].zeit, 0.25);
  nah(x("indexVergleich('j')")[1].geld, 0.25);
});

test('Dividenden ohne passende Aktie werden gezählt', () => {
  assert.equal(mitDepot()('VERWAIST'), 1);
});

test('Zufällige Depots: Summen, Steuern und Zinsfuß bleiben stimmig', () => {
  let zahl = 7;
  const R = () => (zahl = (zahl * 48271) % 2147483647) / 2147483647,
    tag = (von, tage) => new Date(Date.parse(von) + R() * tage * 864e5).toISOString().slice(0, 10);
  for (let n = 0; n < 100; n++) {
    const x = app(),
      d = { ...structuredClone(DATEN), div: [] },
      K = [];
    d.aktien.forEach((a, i) => {
      a.Quellensteuer = [0, 0.15, 0.25][i];
      a.Teilfreistellung = R() < 0.3 ? 0.3 : 0;
      for (let k = 0; k < 8; k++) {
        const ex = tag('2022-01-01', 2000);
        d.div.push({ ISIN: a.ISIN, 'Ex-Tag': ex, Zahltag: ex, Betrag: R() * 9 + 0.1, Währung: a['Kurswährung'] });
      }
      let da = 0;
      for (const t of Array.from({ length: 5 }, () => tag('2022-01-01', 1500)).sort()) {
        const v = da > 0 && R() < 0.4,
          s = v ? Math.ceil(da * R()) : Math.ceil(R() * 200);
        da += v ? -s : s;
        K.push({ id: a.ISIN + t + s, w: a.ISIN, s, k: R() * 80 + 1, g: R() * 9, d: t, art: v ? 'v' : 'k' });
      }
    });
    x(`uebernimm(${JSON.stringify(d)});K=${JSON.stringify(K)}`);
    const gesamt = {};
    for (const netto of [false, true]) {
      x(`S.netto=${netto};G=grundlage()`);
      const [k, v, g] = ['k', 'v', 'g'].map((a) => x(`ertraege('${a}',G)`));
      for (const q of ['v', 'ein', 'kurs', 'div', 'st', 'ges']) nah(k[q] + v[q], g[q]);
      nah(g.kurs + g.div - g.st, g.ges);
      assert.ok(g.st > -0.005);
      // mit der Rendite pro Jahr verzinst heben sich alle Ein- und Auszahlungen auf
      const F = [...x('fluss(ids(),G)'), [x('TAG(heute)'), g.v]];
      if (g.pa > -0.5) nah(F.reduce((a, [t, b]) => a + b / (1 + g.pa) ** ((t - F[0][0]) / 365), 0) / g.ein, 0);
      gesamt[netto] = g.ges;
    }
    assert.ok(gesamt.true <= gesamt.false + 0.005);
    const frei = {};
    for (const z of x('alle()')) frei[z.pay.slice(0, 4)] = (frei[z.pay.slice(0, 4)] || 0) + z.frei;
    for (const j in frei) assert.ok(frei[j] <= (j < '2023' ? 801 : 1000) + 0.005);
  }
});

test('Gesamt: alle gezahlten Dividenden, bei verkauften Aktien bis zum Verkauf', () => {
  const x = mitDepot('2027-09-01');
  x("K.push({id:'v',w:'GB3',s:100,k:5,g:0,d:'2026-12-01',art:'v'})");
  // DE1 2.000, XX2 500 und GB3 100 Euro, die GB3-Zahlung von 2027 kommt nach dem Verkauf
  x("S.gesamt=true;S.tab='analyse';S.ana='d'");
  nah(x('sum(imZeitraum(alle()))'), 2600);
  assert.ok(x('V.analyse(alle())').includes('2.600'));
  x("S.tab='start'");
  assert.ok(x('V.start(alle())').includes('Wer dir bisher wie viel gezahlt hat'));
  // 2.100 Euro auf 3.300 Euro Kaufgeld, XX2 zählt ohne Kaufkurs nicht mit
  x("S.tab='depot'");
  assert.match(x('V.depot(alle())'), /<b>63,6\u00a0%<\/b> deines Kaufwerts/);
  // Kalender und Aktienseite zeigen weiter das gewählte Jahr
  x("S.tab='kalender';S.jahr=2027");
  nah(x('sum(imZeitraum(alle()))'), 0);
});

test('Tilgung: gezahlte Dividenden gemessen am Kaufwert, brutto und netto', () => {
  const x = mitDepot();
  // 2.000 Euro Dividende auf 3.000 Euro Kaufwert, die Gebühr zählt nicht
  assert.match(
    x("S.netto=false;tilgungTeil('DE1',true)"),
    /66,7\u00a0%.*2\.000\u00a0€ von 3\.000\u00a0€.*brutto.*noch 1\.000\u00a0€/s,
  );
  // 1.000 Euro sind frei, auf den Rest gehen 26,375 % Steuern ab
  assert.match(x("S.netto=true;tilgungTeil('DE1',true)"), /57,9\u00a0%.*1\.736\u00a0€.*netto/s);
  assert.match(x("K[0].k=10;tilgungTeil('DE1',true)"), /width:100%.*ganz bezahlt/s);
  assert.match(x("tilgungTeil('XX2',true)"), /fehlt der Kaufkurs/);
});

test('News: Filter nach Aktie, nur sichere Adressen, verkaufte Aktien fehlen', () => {
  const x = app(),
    d = structuredClone(DATEN);
  d.news = [
    {
      ISIN: 'DE1',
      Meldungen:
        '2026-06-10\tZahlen\tBlatt\tErste\thttps://a.example\n2026-06-14\t\tBlatt\tZweite\thttps://b.example\n2026-06-14\t\tBlatt\tBöse\tjavascript:alert(1)',
    },
    { ISIN: 'XX2', Meldungen: '2026-06-12\t\tBlatt\tDritte\thttps://c.example' },
    { ISIN: 'GB3', Meldungen: '2026-06-12\t\tBlatt\tVerkauft\thttps://d.example' },
  ];
  x(
    `uebernimm(${JSON.stringify(d)});K=[['DE1','k'],['XX2','k'],['GB3','k'],['GB3','v']].map(([w,art],i)=>({id:'t'+i,w,s:5,k:9,g:0,d:'2025-01-0'+(i+1),art}))`,
  );
  const titel = (h) => [...h.matchAll(/<b>(.*?)<\/b><span class="mu">/g)].map((m) => m[1]).join();
  assert.equal(titel(x("S.news='';V.news()")), 'Zweite,Dritte,Erste');
  assert.equal(titel(x("S.news='XX2';V.news()")), 'Dritte');
  // Meldungen mit Thema zuerst, je Aktie eine
  assert.equal(titel(x('newsTeil()')), 'Erste,Dritte');
  assert.equal(titel(x("newsWert('DE1')")), 'Zweite,Erste');
  assert.equal(x("newsWert('GB3')"), '');
});

test('Abspaltung: Kaufpreis 0, der Gewinn zählt bei der ursprünglichen Aktie', () => {
  const x = mitDepot('2026-08-01');
  x(
    "WERTE.GB3.von='DE1';WERTE.GB3.z=[];K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'},{id:'v',w:'DE1',s:100,k:28,g:0,d:'2026-07-01',art:'v'},{id:'c',w:'GB3',s:50,k:0,g:0,d:'2025-06-01',art:'k'},{id:'d',w:'GB3',s:50,k:10,g:0,d:'2026-07-01',art:'v'}]",
  );
  // 2.000 Dividende, 200 Verlust aus dem Verkauf, 500 aus der Abspaltung
  const e = x("S.netto=false;ertrag('DE1','k')");
  nah(e.ein, 3000);
  nah(e.kurs, 300);
  nah(e.ges, 2300);
  assert.equal(x("ertrag('GB3','k')"), null);
  // nicht doppelt und nicht als fehlend gemeldet
  const g = x("ertraege('g')");
  nah(g.ges, 2300);
  assert.equal(g.ohne.length, 0);
  // die 500 Euro sind steuerpflichtig, der Verlust von 200 zählt dagegen: 300 × 26,375 %
  nah(x("S.netto=true;ertrag('DE1','k').st"), 79.125);
  assert.match(x("S.wert='GB3';V.wert(alle())"), /durch eine Abspaltung ohne Kaufpreis.*Muster AG/s);
  assert.match(
    x("S.wert='DE1';V.wert(alle())"),
    /Kaufwert<\/span><span>3\.000,00.*Verkaufswert<\/span><span>2\.800,00.*Verkaufsverlust.*200,00.*Abspaltung Probe plc<\/span><span class="plus">\+500,00.*Zusammen.*Gesamtrendite/s,
  );
});

test('Verkaufte Aktien haben in der Auswertung einen eigenen Abschnitt, nur seit Kauf', () => {
  const x = mitDepot();
  x("K.push({id:'v',w:'DE1',s:100,k:40,g:0,d:'2026-06-01',art:'v'});S.tab='analyse';S.ana='w'");
  const teil = () => x('S.tr=S.tr;V.analyse(alle())').split('Total Return je verkaufte Aktie')[1];
  // 1.000 Kursgewinn und 2.000 Dividende auf 3.000 Kaufwert
  assert.match(teil(), /\+100,0\u00a0%.*Muster AG/s);
  x("S.tr='j'");
  assert.equal(teil(), undefined);
});

test('Gesamt: Jahre mit erwarteten Zahlungen, Prognose fürs nächste Jahr und Veränderung zum Vorjahr', () => {
  const x = mitDepot('2026-08-15');
  x(
    "WERTE.DE1.z.push(['2027-05-04','2027-05-06',25,'s','€']);J1=2028;S.netto=false;S.gesamt=true;S.tab='analyse';S.ana='d'",
  );
  const h = x('wachstumTeil(alle())');
  // 2026: 2.000 und 100 gezahlt, 500 kommen noch. 2027: 2.500 und 100 geschätzt
  assert.match(h, /500\u00a0€ enthalten, die noch kommen/);
  assert.match(h, /aria-label="2026: 2\.600\u00a0€"/);
  assert.match(h, /aria-label="2027: 2\.600\u00a0€, 0,0\u00a0% gegenüber 2026"/);
  assert.ok(h.includes('2027<br>Prognose'));
  assert.ok(!h.includes('2028'));
  // oben zählt weiter nur, was schon gezahlt ist
  assert.match(x('V.analyse(alle())'), /Gezahlt, brutto<b>2\.100/);
});

test('Wer erhöht, wer kürzt: verkaufte Aktien und solche ohne Dividende bleiben draußen', () => {
  const x = mitDepot('2027-09-01');
  x(
    "WERTE.DE1.z.push(['2027-05-04','2027-05-06',25,'','€']);WERTE.XX2.z=[];S.jahr=2027;S.tab='analyse';S.ana='d';K.push({id:'v',w:'GB3',s:100,k:5,g:0,d:'2026-12-01',art:'v'})",
  );
  const teil = () => x('V.analyse(alle())').split('Wer erhöht, wer kürzt?')[1];
  assert.match(teil(), /Muster AG.*\+25,0\u00a0%/s);
  assert.ok(!teil().includes('Probe plc'));
  assert.ok(!teil().includes('Sample Inc'));
  // auf der Seite der verkauften Aktie enden die Jahre mit dem Verkauf
  assert.equal(x("jahreVon('GB3').at(-1)"), 2026);
  assert.equal(x("jahreVon('DE1').at(-1)"), x('J1'));
});

test('Anfang Januar gilt der letzte Kurs als Jahresendkurs', () => {
  const x = mitDepot('2027-01-02');
  assert.equal(x('kursJahr(WERTE.DE1,2026)'), 50);
  assert.equal(x('kursJahr(WERTE.DE1,2025)'), 0);
});
test('Zahltag vorbei, aber nur geschätzt: die App weist darauf hin', () => {
  assert.equal(mitDepot('2026-08-15')('nochGeschaetzt(alle()).length'), 0);
  assert.equal(mitDepot('2026-09-02')('nochGeschaetzt(alle()).map((z)=>z.id).join()'), 'XX2');
});
test('Analyse eines Jahres ohne Dividenden bleibt kurz', () => {
  const x = mitDepot('2026-06-15');
  x("S.tab='analyse';S.jahr=2025");
  assert.match(x('V.analyse(alle())'), /keine Dividenden/);
  assert.doesNotMatch(x('V.analyse(alle())'), /Wie abhängig/);
});

test('Depotauswertung mit Steuern auf Verkäufe lässt sich netto zeichnen', () => {
  const x = mitDepot('2026-06-15');
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'},{id:'b',w:'DE1',s:90,k:90,g:0,d:'2026-02-01',art:'v'}];S.tab='analyse';S.ana='w';S.netto=true",
  );
  assert.match(x('V.analyse(alle())'), /class="minus">− [\d.,]+/);
});

test('Dividendenrendite früherer Jahre: Bestand und Kurs von damals', () => {
  const x = mitDepot('2026-06-15');
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'},{id:'b',w:'DE1',s:300,k:40,g:0,d:'2026-01-01',art:'k'},{id:'c',w:'GB3',s:10,k:3,g:0,d:'2026-02-01',art:'k'}];WERTE.DE1.je={2025:20};WERTE.DE1.z=[['2025-05-01','2025-05-03',1,'','€']];S.jahr=2025;S.netto=false",
  );
  assert.equal(x("posEnde('DE1',2025).v"), 2000);
  assert.equal(x("posEnde('DE1',2026).v"), 20000);
  assert.equal(x("posEnde('GB3',2025).v"), 0);
  x("S.tab='analyse'");
  assert.match(x('V.analyse(alle())'), /auf Depotwert Ende 2025<b>5,0/);
  assert.match(x('WERTE.DE1.je={};V.analyse(alle())'), /auf Depotwert Ende 2025<b>offen/);
  x('WERTE.DE1.je={2025:20}');
  x("S.tab='depot'");
  assert.match(x('V.depot(alle())'), /Im Schnitt <b>5,0/);
});

test('Unterjährig gekauft: nur erhaltene Dividenden und Kursgewinne ab dem Kauf zählen', () => {
  const x = mitDepot('2026-08-01');
  // 100 Stück seit 2025, 100 Stück erst nach der Dividende von 20 Euro im Mai gekauft
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'},{id:'b',w:'DE1',s:100,k:45,g:0,d:'2026-06-01',art:'k'}];S.jahr=2026;S.netto=false;S.wert='DE1'",
  );
  const e = x("ertrag('DE1','j')");
  nah(e.start, 4000);
  nah(e.zukauf, 4500);
  nah(e.div, 2000);
  nah(e.kurs, 10000 - 8500);
  nah(e.pz, 3500 / 8500);
  // Der Kauf vom 1. Juni zählt nur für 214 von 365 Tagen: 2.000 Euro auf 158,6 statt 200 Stück, also auf 7.932 Euro Wert und 5.638 Euro Kaufwert
  nah(x("posEnde('DE1',2026).sz"), 100 + (100 * 214) / 365);
  nah(x("posEnde('DE1',2026).vz"), 50 * (100 + (100 * 214) / 365));
  nah(x("posEnde('DE1',2026).cz"), 3000 + (4500 * 214) / 365);
  assert.match(
    x('V.wert(alle())'),
    /auf Kaufkurs, brutto<b>35,5.*im Jahresschnitt 159 Stück.*auf Kurs, brutto<b>25,2/s,
  );
  x("S.tab='depot'");
  assert.match(x('V.depot(alle())'), /Im Schnitt <b>25,2.*nur für seine Tage im Depot.*im Jahresschnitt 159 Stück/s);
  x("S.bezug='kauf'");
  assert.match(x('V.depot(alle())'), /Im Schnitt <b>35,5/);
  x("S.tab='analyse';S.ana='d'");
  assert.match(x('V.analyse(alle())'), /auf Depotwert heute<b>25,2/);
  // im Jahr danach liegt alles das ganze Jahr im Depot
  nah(x("posEnde('DE1',2027).vz"), 10000);
});

test('Dividendenrendite: Verkäufe im Jahr zählen bis zum Verkaufstag, ganz Verkauftes bleibt draußen', () => {
  const x = mitDepot('2026-06-15');
  // 2025 hat 365 Tage. 400 Stück seit 2024, am 1. Juli 2025 davon 300 verkauft: 184 Tage vor dem Jahresende
  x(
    "K=[{id:'a',w:'DE1',s:400,k:30,g:0,d:'2024-03-01',art:'k'},{id:'b',w:'DE1',s:300,k:40,g:0,d:'2025-07-01',art:'v'}];WERTE.DE1.je={2025:20};WERTE.DE1.z=[['2025-05-01','2025-05-03',1,'','€']];S.jahr=2025;S.netto=false",
  );
  const p = x("posEnde('DE1',2025)");
  nah(p.s, 100);
  nah(p.sz, 400 - (300 * 184) / 365);
  nah(p.vz, 20 * (400 - (300 * 184) / 365));
  // 400 Euro Dividende auf 248,8 Stück zu 20 Euro
  x("S.tab='analyse';S.ana='d'");
  assert.match(x('V.analyse(alle())'), /auf Depotwert Ende 2025<b>8,0/);
  // Schaltjahr: ein Kauf am 1. Juli 2024 hat 184 von 366 Tagen vor sich
  nah(x("restJahr('2024-07-01',2024)"), 184 / 366);
  nah(x("restJahr('2023-07-01',2024)"), 1);
  nah(x("restJahr('2025-01-01',2024)"), 0);
  // ganz verkauft: zählt weder oben noch unten
  x(
    "K.push({id:'c',w:'DE1',s:100,k:40,g:0,d:'2025-12-01',art:'v'},{id:'d',w:'GB3',s:100,k:3,g:0,d:'2024-01-01',art:'k'})",
  );
  x("WERTE.GB3.je={2025:4};WERTE.GB3.z=[['2025-07-01','2025-08-01',80,'','Pence']]");
  nah(x("posEnde('DE1',2025).vz"), 0);
  assert.match(x('V.analyse(alle())'), /auf Depotwert Ende 2025<b>25,0/);
});

test('Bestand lässt sich auch über .map(pos) holen', () => {
  const x = mitDepot('2026-08-01');
  nah(x('aktiv().map(pos).reduce((a,p)=>a+p.v,0)'), x('aktiv().reduce((a,id)=>a+pos(id).v,0)'));
  nah(x('aktiv().map(pos)[0].sz'), x('pos(aktiv()[0]).s'));
});

test('Reiter Depot: Depotwert und Einsatz stehen oben, egal welches Jahr gewählt ist', () => {
  const x = mitDepot('2026-08-01');
  x("K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'}];S.tab='depot'");
  for (const jahr of [2025, 2026, 2027]) {
    x(`S.jahr=${jahr}`);
    assert.match(x('V.depot(alle())'), /class="gross">5\.000.€<.*3\.000.€ eingesetzt, plus 2\.000.€/s);
  }
});

test('Ein Jahr: seitdem verkaufte Aktien zählen bis zum Verkauf mit', () => {
  const x = mitDepot('2026-08-01');
  // Muster AG: 100 Stück seit 2025, vor einem Jahr 40 Euro wert, am 1. Juni 2026 alles zu 60 Euro verkauft, davor 2.000 Euro Dividende
  x("K.push({id:'v',w:'DE1',s:100,k:60,g:0,d:'2026-06-01',art:'v'})");
  const e = x("ertrag('DE1','j')");
  nah(e.start, 4000);
  nah(e.erloes, 6000);
  nah(e.div, 2000);
  nah(e.ges, 4000);
  nah(e.pz, 1);
  assert.equal(e.gesch, false);
  assert.ok(x("ertraege('j').l.some((e)=>e.id==='DE1')"));
  assert.match(x("S.tab='analyse';S.ana='w';S.tr='j';V.analyse(alle())"), /Muster AG<small>inzwischen verkauft/);
  // netto geht die Steuer auf den Verkauf ab
  assert.ok(x("S.netto=true;ertrag('DE1','j').st") > 0);
  x('S.netto=false');
  // ohne Vorjahreskurs wird er zwischen Kauf (30 Euro am 1.1.2025) und Verkauf (60 Euro am 1.6.2026) geschätzt
  x('WERTE.DE1.alt=0');
  const g = x("ertrag('DE1','j')");
  assert.equal(g.gesch, true);
  nah(g.start, 100 * 30 * Math.pow(2, 212 / 516));
  assert.equal(x("ertraege('j').gesch.join()"), 'Muster AG');
  assert.match(x('V.analyse(alle())'), /Bei Muster AG ist der Kurs vor einem Jahr geschätzt/);
  // liegt der Tag mehr als einen Monat vor dem ersten bekannten Kurs, gibt es keine Schätzung
  assert.equal(x("kursUm('DE1','2024-10-01')"), 0);
  nah(x("kursUm('DE1','2024-12-15')"), 30);
  // noch im Depot und ohne Vorjahreskurs: bleibt wie bisher draußen und wird genannt
  assert.equal(x("ertrag('GB3','j')"), null);
  assert.ok(x("ertraege('j').ohne.includes('Probe plc')"));
  // länger als ein Jahr verkauft: gehört nicht mehr dazu und steht auch nicht unter „Nicht dabei“
  const y = mitDepot('2027-08-01');
  y("K.push({id:'v',w:'DE1',s:100,k:60,g:0,d:'2026-06-01',art:'v'})");
  assert.equal(y("ertrag('DE1','j')"), null);
  assert.ok(!y("ertraege('j').ohne.includes('Muster AG')"));
});

// Airtable als Attrappe: merkt sich jede Abfrage und beantwortet Lesen, Ändern und Löschen der Transaktionen
function mitAirtable(heute, zeilen = []) {
  const x = app(heute);
  x(`uebernimm(${JSON.stringify(DATEN)});DATEN=null;zeig=()=>{};TOKEN='t';bereit=true`);
  x(`var AT_LOG=[],AT_FEHLER=null,AT_T=${JSON.stringify(zeilen)},AT_D=${JSON.stringify({ Aktien: DATEN.aktien, Dividenden: DATEN.div, Wechselkurse: DATEN.fx })};
  fetch=async(url,o={})=>{
    const [,tab,rec]=decodeURIComponent(url.split('?')[0]).split('/').slice(4),m=o.method||'GET',
      antwort=(status,d={})=>({ok:status<300,status,json:async()=>d}),
      fehler=AT_FEHLER&&AT_FEHLER(m,tab,rec,o.body||'');
    AT_LOG.push(m+' '+tab);
    if(fehler)return antwort(fehler);
    if(m==='GET')return antwort(200,{records:tab==='Transaktionen'?AT_T:(AT_D[tab]||[]).map((fields,i)=>({id:'rec'+i,fields}))});
    if(m==='DELETE'){const da=AT_T.some((z)=>z.id===rec);AT_T=AT_T.filter((z)=>z.id!==rec);return antwort(da?200:404)}
    const b=JSON.parse(o.body);
    if(rec){const z=AT_T.find((z)=>z.id===rec);if(!z)return antwort(404);Object.assign(z.fields,b.fields);return antwort(200,z)}
    const z={id:'recNeu'+AT_T.length,fields:b.records[0].fields};AT_T.push(z);return antwort(200,{records:[z]})
  }`);
  return x;
}

test('Dividenden lädt die App nur einmal pro Woche, alles andere täglich', async () => {
  const x = mitAirtable('2026-06-15'),
    gelesen = () => x('AT_LOG.map((z)=>z.slice(4)).sort().join()');
  await x('abgleich()');
  assert.equal(gelesen(), 'Aktien,Dividenden,Merkliste,News,Transaktionen,Vergleich,Wechselkurse');
  // am nächsten Tag: ohne Dividenden, die alten bleiben stehen
  x('DATEN.zeit-=864e5;DATEN.divZeit-=864e5;AT_LOG.length=0');
  await x('abgleich()');
  assert.equal(gelesen(), 'Aktien,Merkliste,News,Transaktionen,Vergleich,Wechselkurse');
  assert.equal(x('DATEN.div.length'), DATEN.div.length);
  assert.ok(x('WERTE.DE1.z.length') > 0);
  // steht eine neue Aktie in Airtable, kommen die Dividenden gleich mit
  x(
    "DATEN.zeit-=864e5;AT_D.Aktien.push({Aktie:'Neu SE',ISIN:'DE9',Kurswährung:'EUR',Kurs:10,Kurstag:'2026-06-12'});AT_LOG.length=0",
  );
  await x('abgleich()');
  assert.equal(gelesen(), 'Aktien,Dividenden,Merkliste,News,Transaktionen,Vergleich,Wechselkurse');
  assert.ok(x('!!WERTE.DE9'));
  // nach einer Woche wieder mit
  x('DATEN.zeit-=864e5;DATEN.divZeit-=7*864e5;AT_LOG.length=0');
  await x('abgleich()');
  assert.equal(gelesen(), 'Aktien,Dividenden,Merkliste,News,Transaktionen,Vergleich,Wechselkurse');
  // „Daten aktualisieren“ lädt sofort alles
  x('AT_LOG.length=0');
  await x('abgleich(true)');
  assert.ok(gelesen().includes('Dividenden'));
  // ein alter Gerätespeicher ohne Zeitangabe lädt einmal neu
  x('DATEN.zeit-=864e5;delete DATEN.divZeit;AT_LOG.length=0');
  await x('abgleich()');
  assert.ok(gelesen().includes('Dividenden'));
});

test('Eine Änderung, die Airtable nie annimmt, hält die späteren nicht auf', async () => {
  const kauf = {
      Aktie: 'Muster AG',
      ISIN: 'DE1',
      Art: 'Kauf',
      Datum: '2025-01-01',
      Stückzahl: 100,
      'Kurs in Euro': 30,
    },
    x = mitAirtable('2026-06-15', [{ id: 'recDa', fields: kauf }]);
  await x('abgleich()');
  // Der Kauf recWeg ist in Airtable gelöscht, das Gerät kennt ihn noch und ändert ihn. Danach kommt ein neuer Kauf.
  x(
    "K.push({id:'recWeg',rid:'recWeg',w:'DE1',s:5,k:10,g:0,d:'2026-03-02',art:'k'});OFFEN=[{op:'set',k:K.at(-1),nr:1},{op:'set',k:{id:'neu1',w:'DE1',s:7,k:20,g:0,d:'2026-06-01',art:'k'},nr:2}]",
  );
  await x('abgleich()');
  assert.equal(x('OFFEN.length'), 0);
  assert.equal(x('VERLOREN.length'), 1);
  assert.match(x('VERLOREN[0]'), /Der Kauf vom 2\. März 2026 \(Muster AG\) wurde in Airtable inzwischen gelöscht/);
  assert.ok(x("AT_T.some((z)=>z.fields['App-ID']==='neu1')"));
  assert.ok(!x("K.some((k)=>k.id==='recWeg')"));
  assert.equal(x('meldung'), '');
  // falscher Schlüssel: nichts wird verworfen, alles wartet
  x("AT_FEHLER=(m)=>m!=='GET'&&401;OFFEN=[{op:'set',k:{id:'neu2',w:'DE1',s:1,k:1,g:0,d:'2026-06-02',art:'k'},nr:3}]");
  await x('abgleich()');
  assert.equal(x('OFFEN.length'), 1);
  assert.equal(x('VERLOREN.length'), 1);
  assert.match(x('meldung'), /Schlüssel/);
  // fehlt nur das Schreibrecht (403) und die Zeile ist noch da, wartet die Änderung ebenfalls
  x(
    "AT_FEHLER=(m)=>m!=='GET'&&403;OFFEN=[{op:'set',k:{id:'recDa',rid:'recDa',w:'DE1',s:100,k:31,g:0,d:'2025-01-01',art:'k'},nr:5}]",
  );
  await x('abgleich()');
  assert.equal(x('OFFEN.length'), 1);
  assert.equal(x('VERLOREN.length'), 1);
  // Airtable lehnt die Angaben eines Eintrags ab (422): Er bleibt in der Schlange und wird genannt, der nächste geht durch
  x(
    "AT_FEHLER=(m,t,r,b)=>m!=='GET'&&b.includes('neu2')&&422;OFFEN=[{op:'set',k:{id:'neu2',w:'DE1',s:1,k:1,g:0,d:'2026-06-02',art:'v'},nr:3},{op:'set',k:{id:'neu3',w:'DE1',s:2,k:2,g:0,d:'2026-06-03',art:'k'},nr:4}]",
  );
  await x('abgleich()');
  assert.equal(x('OFFEN.map((o)=>o.k.id).join()'), 'neu2');
  assert.equal(x('VERLOREN.length'), 1);
  assert.match(x('meldung'), /Der Verkauf vom 2\. Juni 2026 \(Muster AG\): Airtable lehnt die Angaben ab/);
  assert.ok(x("AT_T.some((z)=>z.fields['App-ID']==='neu3')"));
  assert.ok(x("K.some((k)=>k.id==='neu2')"));
  // in der nächsten Stunde fragt die App dafür nicht noch einmal an, mit „Daten aktualisieren“ schon
  x('AT_LOG.length=0');
  await x('abgleich()');
  assert.equal(x("AT_LOG.filter((z)=>z.startsWith('PATCH')).length"), 0);
  assert.match(x('meldung'), /lehnt die Angaben ab/);
  await x('abgleich(true)');
  assert.equal(x("AT_LOG.filter((z)=>z.startsWith('PATCH')).length"), 1);
  // nach der Korrektur geht der Eintrag durch
  x("AT_FEHLER=null;vormerken('set',{id:'neu2',w:'DE1',s:1,k:1,g:0,d:'2026-06-02',art:'k'})");
  await x('abgleich()');
  assert.equal(x('OFFEN.length'), 0);
  assert.equal(x('meldung'), '');
  // Löschen einer Zeile, die schon weg ist, gilt als erledigt
  x("OFFEN=[{op:'del',k:{id:'recFort',rid:'recFort',w:'DE1',s:1,k:1,g:0,d:'2026-06-02',art:'k'},nr:6}]");
  await x('abgleich()');
  assert.equal(x('OFFEN.length'), 0);
  assert.equal(x('VERLOREN.length'), 1);
});

test('Umschichten: Steuern, Rest und Dividende stimmen, das echte Depot bleibt unberührt', () => {
  const x = mitDepot('2026-06-15');
  // 100 Stück zu 30 Euro gekauft, heute 50 Euro
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'}];WERTE.DE1.z=[['2026-05-04','2026-05-06',20,'','€'],['2027-05-04','2027-05-06',2,'s','€']];WERTE.XX2.z=[['2027-08-01','2027-09-01',5,'s','€']];S.netto=false",
  );
  const vorher = x('JSON.stringify(K)');
  x("PLAN={geld:1000,l:[{id:'p1',art:'v',w:'DE1',s:50},{id:'p2',art:'k',w:'XX2',s:20}]}");
  const R = x('planRechnung()');
  nah(R.erloes, 2500);
  // 1.000 Euro Gewinn, der Pauschbetrag ist durch die Dividende im Mai verbraucht
  nah(R.steuer, 263.75);
  nah(R.kaeufe, 2000);
  nah(R.rest, 1000 + 2500 - 263.75 - 2000);
  nah(R.vor.brutto, 200);
  nah(R.nach.brutto, 100 + 100);
  nah(R.nach.wert, 2500 + 2000);
  assert.equal(x('JSON.stringify(K)'), vorher);
  assert.match(x('V.plan()'), /Noch übrig/);
});
test('Umschichten nach Prozent: Das Geld nach Steuern wird verteilt und bei jeder Änderung neu gerechnet', () => {
  const x = app();
  x(`uebernimm(${JSON.stringify(DATEN)});K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'}];
    var kauf=(id,kurs,m)=>({id,art:'k',w:'n'+id,name:id,kurs,dps:0,mon:[6],...m});
    var stueck=()=>planRechnung().gut.filter((q)=>q.art==='k').map((q)=>q.id+q.s).join()`);
  // 20 und 80 % von 10.000 Euro, Kurse 30 und 45: 66 mal 30 und 178 mal 45, 10 Euro bleiben
  x("PLAN={geld:10000,l:[kauf('A',30,{p:20}),kauf('B',45,{p:80})]}");
  assert.equal(x('stueck()'), 'A66,B178');
  nah(x('planRechnung().rest'), 10);
  // mehr Geld: ohne neue Eingabe mehr Stücke
  x('PLAN.geld=20000');
  assert.equal(x('stueck()'), 'A132,B356');
  // mit Verkauf: verteilt wird der Erlös nach Steuern, nie mehr als da ist
  x("PLAN={...PLAN,geld:0,l:[{id:'v',art:'v',w:'DE1',s:50},...PLAN.l]}");
  const R = x('planRechnung()');
  assert.ok(R.steuer > 0);
  nah(R.geld, 2500 - R.steuer);
  assert.ok(R.rest >= 0 && R.rest < 30, `Rest ${R.rest}`);
  // Rest vom Abrunden füllt nur bei 100 % auf
  x("PLAN={geld:1000,l:[kauf('A',300,{p:50}),kauf('B',7,{p:50})]}");
  assert.equal(x('stueck()'), 'A2,B57');
  x("PLAN={geld:1000,l:[kauf('A',300,{p:50}),kauf('B',7,{p:40})]}");
  assert.equal(x('stueck()'), 'A1,B57');
  assert.match(x('V.plan()'), /90\u00a0% von 1\.000\u00a0€ sind verteilt, nur ganze Stücke\. 10\u00a0% sind noch frei/);
  // neben fester Stückzahl gelten Prozente für das ganze Geld
  x("PLAN={geld:1000,l:[kauf('A',10,{s:80}),kauf('B',10,{p:20})]}");
  assert.equal(x('stueck()'), 'A80,B20');
  nah(x('planRechnung().rest'), 0);
  x('PLAN.l[1].p=50');
  assert.match(x('V.plan()'), /Es fehlen.*zusammen ist das zu viel/s);
  // reicht nicht für ein Stück oder noch kein Geld: der Schritt bleibt stehen, zählt aber nicht
  x("PLAN={geld:0,l:[kauf('A',10,{p:100})]}");
  assert.equal(x('planRechnung().leer.length'), 1);
  assert.match(x('V.plan()'), /100\u00a0% vom Geld, das reicht nicht für ein Stück/);
  assert.doesNotMatch(x('V.plan()'), /NaN|undefined/);
  // Speichern und Lesen, Ausgleichen ist dann nicht nötig
  x(
    "PLAN.geld=100;planLaden(JSON.parse(JSON.stringify({geld:100,l:[kauf('A',10,{p:30}),{id:'z',w:'DE1',art:'v',p:30}]})))",
  );
  assert.equal(x('PLAN.l.length+"/"+PLAN.l[0].p'), '1/30');
  assert.equal(x('planAusgleich(planRechnung())'), null);
});
test('Käufe über die Monate: gleich verteilt ab jetzt, Regler ergeben immer 100 %', () => {
  const x = mitDepot('2026-10-05'),
    a = (q) => [...x(q)].map((v) => Math.round(v * 10) / 10).join();
  assert.equal([...x('planMonate()')].join(), '2026-10,2026-11,2026-12');
  assert.equal(a('planAnteile({})'), '33.3,33.3,33.3');
  // der erste Regler lässt den Rest gleich verteilt, der nächste rührt ihn nicht an
  x("var m=planSchieben('2026-10',50,{})");
  assert.equal(a('planAnteile(m)'), '50,25,25');
  x("m=planSchieben('2026-11',10,m)");
  assert.equal(a('planAnteile(m)'), '50,10,40');
  // zu viel: verschobene Monate weichen im Verhältnis
  x("m=planSchieben('2026-12',70,m)");
  assert.equal(a('planAnteile(m)'), '25,5,70');
  x("m=planSchieben('2026-12',40,m)");
  assert.equal(a('planAnteile(m)'), '50,10,40');
  x("m={'2026-10':100,'2026-11':0,'2026-12':0};m=planSchieben('2026-10',40,m)");
  assert.equal(a('planAnteile(m)'), '40,30,30');
  // ein vergangener Monat fällt weg, der Rest füllt auf
  assert.equal(a("planAnteile({'2026-09':60,'2026-10':20})"), '20,40,40');
  assert.equal(a("planAnteile({'2026-10':20,'2026-11':20,'2026-12':10})"), '40,40,20');
  // im Dezember geht es um das ganze nächste Jahr
  const y = mitDepot('2026-12-27');
  assert.equal(y("planMonate().length+' '+planMonate()[0]+' '+planMonate().at(-1)"), '12 2027-01 2027-12');
  // Raten: ganze Stücke, zusammen genau so viele wie geplant, auch bei wenigen oder krummen Stücken
  for (const s of [3, 100, 1000, 7.5]) {
    const r = [...y(`planRaten([{id:'k',w:'DE1',s:${s},k:1}],planAnteile({}))`)];
    nah(
      r.reduce((b, q) => b + q.s, 0),
      s,
    );
    assert.ok(r.every((q) => q.s > 0 && (s % 1 || Number.isInteger(q.s)) && q.d.endsWith('-01')));
  }
});
test('Käufe über die Monate: Dividende zählt nur für Raten vor dem Ex-Tag, im Folgejahr voll', () => {
  const x = mitDepot('2026-12-27');
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'}];WERTE.DE1.z=[['2027-05-04','2027-05-06',2,'s','€'],['2028-05-04','2028-05-06',2,'s','€']];WERTE.XX2.z=[['2027-03-01','2027-03-15',1,'','€'],['2027-12-15','2028-01-05',1,'s','€'],['2028-03-01','2028-03-15',1,'s','€']];WERTE.GB3.z=[];J1=2028;S.netto=false;S.tab='plan'",
  );
  const vorher = x('JSON.stringify(K)');
  // 1.200 Stück in zwölf Raten. Am 1. März gekaufte Stücke kommen für den Ex-Tag am selben Tag zu spät.
  x("PLAN={geld:120000,l:[{id:'p',art:'k',w:'XX2',s:1200}]}");
  const w = x('planWirkung(planRechnung())');
  assert.equal([...w.aktien[0].ex].map((t) => t.s).join(), '200,1200');
  nah(w.jahre[0].ohne, 200);
  nah(w.jahre[0].mit, 200 + 200);
  // im Januar 2028 der Zahltag vom Dezember, dazu der März, jeweils mit allen Stücken
  nah(w.jahre[1].mit, 200 + 1200 + 1200);
  // alles im Januar: der März zählt voll
  x("PLAN.mon=planSchieben('2027-01',100,{})");
  nah(x('planWirkung(planRechnung())').jahre[0].mit, 200 + 1200);
  // ein Verkauf im Plan gilt ab heute
  x("PLAN.l.push({id:'v',art:'v',w:'DE1',s:50})");
  nah(x('planWirkung(planRechnung())').jahre[0].mit, 100 + 1200);
  const h = x('V.plan()');
  assert.match(
    h,
    /Wann du kaufst.*Januar bis Dezember 2027.*Mehr Dividende 2027.*Mehr Dividende 2028.*Deine Dividende damit.*Ex-Tage 2027.*1\. Mär.*1\.200 von 1\.200 Stück.*etwa 15\. Dez.*Das ändert sich/s,
  );
  assert.doesNotMatch(h, /NaN|undefined/);
  assert.equal(x('JSON.stringify(K)'), vorher);
  // fehlt die Schätzung für das Folgejahr, steht es da. Ohne Käufe gibt es keine Regler.
  x('WERTE.XX2.z.splice(1)');
  assert.match(x('V.plan()'), /Für Sample Inc fehlt noch die Schätzung für 2028/);
  x('PLAN.l.shift()');
  assert.doesNotMatch(x('V.plan()'), /Wann du kaufst/);
  // Speichern und Lesen
  x("planLaden({geld:1,l:[],mon:{'2027-02':30,quatsch:5,'2027-03':-1}})");
  assert.equal(x('JSON.stringify(PLAN.mon)'), '{"2027-02":30}');
});
test('Prozente ausgleichen: im gleichen Verhältnis auf 100 %, neben festen Käufen auf den Rest', () => {
  const x = app();
  x(`uebernimm(${JSON.stringify(DATEN)});K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'}];
    var kauf=(id,kurs,m)=>({id,art:'k',w:'n'+id,name:id,kurs,dps:0,mon:[6],...m});
    var p=(q)=>q&&q.l.filter((y)=>y.p).map((y)=>y.p).join()`);
  x("PLAN={geld:90000,l:[kauf('A',10,{p:40}),kauf('B',10,{p:20})]}");
  assert.equal(x('p(planProzentAusgleich())'), '66.67,33.33');
  assert.match(x('V.plan()'), /Prozente ausgleichen.*aus 40\u00a0% und 20\u00a0% werden 66,7\u00a0% und 33,3\u00a0%/s);
  x('planAusgleichen()');
  const R = x('planRechnung()');
  nah(R.proz, 100);
  assert.ok(R.rest >= 0 && R.rest < 10, `Rest ${R.rest}`);
  assert.equal(x('planProzentAusgleich()'), null);
  assert.match(x('V.plan()'), /Prozente im gleichen Verhältnis angepasst\..*rückgängig/s);
  assert.doesNotMatch(x('V.plan()'), /Prozente ausgleichen/);
  x('planZurueck()');
  assert.equal(x('p(PLAN)'), '40,20');
  // drei gleiche: die Summe stimmt auch gerundet, 33,3 dreimal gilt schon als verteilt
  assert.equal(x("p(planProzentAusgleich({geld:9e4,l:[1,2,3].map((i)=>kauf('C'+i,10,{p:10}))}))"), '33.34,33.33,33.33');
  assert.equal(x("planProzentAusgleich({geld:9e4,l:[1,2,3].map((i)=>kauf('C'+i,10,{p:33.3}))})"), null);
  // zu viel geht herunter
  assert.equal(x("p(planProzentAusgleich({geld:9e4,l:[kauf('A',10,{p:90}),kauf('B',10,{p:60})]}))"), '60,40');
  // 30.000 von 90.000 gehen in einen Kauf mit fester Stückzahl, für die Prozente bleiben zwei Drittel
  x("PLAN={geld:90000,l:[kauf('A',10,{p:40}),kauf('B',10,{p:40}),kauf('F',10,{s:3000})]}");
  assert.equal(x('p(planProzentAusgleich())'), '33.33,33.33');
  assert.ok(x('planRechnung(planProzentAusgleich()).rest') >= 0);
  // kein Geld oder alles fest vergeben: nichts auszugleichen
  assert.equal(x('planProzentAusgleich({...PLAN,geld:0})'), null);
  assert.equal(x('planProzentAusgleich({...PLAN,geld:30000})'), null);
  assert.equal(x("planProzentAusgleich({geld:100,l:[kauf('F',10,{s:3})]})"), null);
});
test('Szenarien: gespeichert wird die Eingabe, geöffnet entsteht derselbe Plan, das Depot bleibt gleich', () => {
  const x = mitDepot('2026-12-27');
  x("S.tab='plan';S.netto=false;J1=2028");
  assert.equal(x('szLeiste()'), '');
  const vorher = x('JSON.stringify(K)');
  x(
    "PLAN={geld:10000,mon:{'2027-03':40},l:[{id:'p1',art:'k',w:'DE1',p:50},{id:'p2',art:'k',w:'neup2',name:'<b>Neu</b>',kurs:10,dps:1,mon:[6],s:20}]}",
  );
  assert.equal(x('szUngesichert()'), true);
  x("SZ=[{id:'s1',name:'Eins <i>',plan:szPlan(PLAN)}];PLAN={...PLAN,sz:'s1'}");
  assert.equal(x('szUngesichert()'), false);
  assert.match(x('V.plan()'), /Szenario „Eins &#60;i&#62;“/);
  // die gerechnete Stückzahl eines Prozent-Kaufs zählt nicht als Änderung, eine neue Eingabe schon
  x('PLAN={...PLAN,l:planAufteilen(PLAN).l}');
  assert.equal(x('szUngesichert()'), false);
  x('PLAN={...PLAN,geld:20000}');
  assert.equal(x('szUngesichert()'), true);
  assert.match(x('V.plan()'), /“, geändert/);
  // das Szenario selbst bleibt dabei, wie es war, auch über Speichern und Lesen
  x('szLesen(JSON.parse(JSON.stringify(SZ)));PLAN={...planPruefen(SZ[0].plan),sz:SZ[0].id}');
  assert.equal(x('PLAN.geld+"/"+PLAN.l[0].p+"/"+PLAN.l[1].s+"/"+PLAN.mon["2027-03"]'), '10000/50/20/40');
  assert.equal(x('szUngesichert()'), false);
  assert.equal(x('planRechnung().gut.length'), 2);
  // jedes Szenario rechnet mit seinen eigenen Monaten
  x('PLAN={...PLAN,mon:{}}');
  const w = (q) => x(`JSON.stringify(planWirkung(planRechnung(SZ[0].plan)${q}).jahre)`);
  assert.notEqual(w(',SZ[0].plan.mon'), w(''));
  assert.doesNotMatch(x('szText(SZ[0].plan)'), /<b>/);
  // Unbrauchbares fällt beim Lesen weg
  x("szLesen([null,{id:'a'},{id:'b',name:'B',plan:{}},{id:'c',name:'C',plan:{geld:1,l:[]}}])");
  assert.equal(x('SZ.map((s)=>s.id).join()'), 'c');
  x('szLesen(undefined)');
  assert.equal(x('SZ.length'), 0);
  assert.equal(x('JSON.stringify(K)'), vorher);
});
test('Umschichten: andere Aktie, zu großer Verkauf, Eingabe mit Tausenderpunkt', () => {
  const x = mitDepot('2026-06-15');
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'}];PLAN={geld:0,l:[{id:'p1',art:'v',w:'DE1',s:101},{id:'p2',art:'k',w:'neup2',name:'<b>Neu</b>',kurs:10,dps:0.5,mon:[6],s:200}]}",
  );
  const R = x('planRechnung()');
  assert.equal(R.schlecht.length, 1);
  nah(R.nach.brutto - R.vor.brutto, 100);
  nah(R.rest, -2000);
  const h = x('V.plan()');
  assert.match(h, /Es fehlen/);
  assert.match(h, /passt nicht mehr/);
  assert.doesNotMatch(h, /<b>Neu/);
  assert.deepEqual([...x("['10.000','1.000,5','1.5','1,5','250'].map(zahl)")], [10000, 1000.5, 1.5, 1.5, 250]);
  x("planLaden({geld:-5,l:[null,{id:'a'},{id:'b',w:'DE1',s:1,art:'k'}]})");
  assert.equal(x('PLAN.geld+"/"+PLAN.l.length'), '0/1');
});

test('Ausblick zeigt Pfeile mit der Veränderung bis zum letzten Jahr', () => {
  const x = mitDepot('2026-06-15');
  x(
    "K=[{id:'a',w:'DE1',s:10,k:30,g:0,d:'2025-01-01',art:'k'}];J0=2025;J1=2028;WERTE.DE1.z=[['2025-05-04','2025-05-06',10,'','€'],['2026-05-04','2026-05-06',12,'','€'],['2027-05-04','2027-05-06',15,'s','€'],['2028-05-04','2028-05-06',12,'s','€']];S.netto=false",
  );
  const h = x('V.ausblick(alle())');
  assert.match(h, />\+20.%<\/text>.*>\+25.%<\/text>.*>− 20.%<\/text>/s);
  assert.match(h, /2027 und 2028 sind Prognosen/);
});

test('Ausblick: größte Depotposition oben, verkaufte Aktien ganz unten', () => {
  const x = mitDepot('2026-06-15'),
    folge = () => [...x('V.ausblick(alle())').matchAll(/jw10"><b><i[^>]*><\/i>([^<]*)/g)].map((m) => m[1]);
  // Wert heute: Muster 100 mal 50, Sample 50 mal 100 plus eine Aktie mehr, Probe 100 mal 5
  x('K[1].s=51');
  assert.deepEqual(folge(), ['Sample Inc', 'Muster AG', 'Probe plc']);
  // alles von Sample verkauft: nach unten, auch hinter kleine Positionen
  x(
    "K[1].d='2025-01-01';WERTE.XX2.z.push(['2025-08-01','2025-09-01',1,'','$']);K.push({id:'d',w:'XX2',s:51,k:90,g:0,d:'2026-01-10',art:'v'})",
  );
  assert.deepEqual(folge(), ['Muster AG', 'Probe plc', 'Sample Inc']);
  assert.equal(x('nachGroesse().length'), x('ids().length'));
});

test('Haltedauer: Zeit im Depot und Zeit, die das Geld im Schnitt angelegt war', () => {
  const x = mitDepot('2026-06-15');
  // 1.000 Euro für vier Jahre, 1.000 Euro für zwei Jahre
  x(
    "K=[{id:'a',w:'DE1',s:10,k:100,g:0,d:'2022-06-15',art:'k'},{id:'b',w:'DE1',s:10,k:100,g:0,d:'2024-06-15',art:'k'}]",
  );
  const d = x("haltedauer(['DE1'])");
  assert.ok(Math.abs(d.jahre - 4) < 0.01 && Math.abs(d.schnitt - 3) < 0.01);
  assert.equal(x("dauerWort(['DE1'])"), '4,0 Jahre gehalten, Geld im Schnitt 3,0');
  // verkauft: nur bis zum Verkauf, unter einem Jahr keine Rendite pro Jahr
  x(
    "K=[{id:'a',w:'DE1',s:10,k:100,g:0,d:'2022-06-15',art:'k'},{id:'b',w:'DE1',s:10,k:120,g:0,d:'2022-12-15',art:'v'}]",
  );
  assert.equal(x("dauerWort(['DE1'])"), '6 Monate gehalten');
  assert.equal(x("proJahr(['DE1'])"), null);
});
test('Total Return je Aktie nach Rendite pro Jahr sortiert', () => {
  const x = mitDepot('2026-06-15');
  // Muster: +67 % in sechs Jahren, Probe: +25 % in gut einem Jahr
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2020-06-15',art:'k'},{id:'b',w:'GB3',s:100,k:4,g:0,d:'2025-05-15',art:'k'}];WERTE.DE1.z=[];WERTE.GB3.z=[];S.netto=false;S.tab='analyse';S.ana='w'",
  );
  const lage = () => {
    const h = x('V.analyse(alle())').split('Total Return je Aktie')[1];
    return h.indexOf('Muster') < h.indexOf('Probe');
  };
  assert.equal(lage(), true);
  x("S.rang='pa'");
  assert.equal(lage(), false);
});

test('Säulen sind genau so hoch wie ihr Betrag, egal aus wie vielen Stücken sie bestehen', () => {
  const x = mitDepot(),
    hoch = (l) => +x(`stapel(${JSON.stringify(l)}, 100, 150)`).match(/height:([\d.]+)px/)[1],
    z = (id, st, v) => ({ id, st, v });
  nah(hoch([z('DE1', 'paid', 60)]), 90);
  nah(
    hoch([z('DE1', 'paid', 20), z('DE1', 'est', 10), z('XX2', 'ann', 10), z('XX2', 'est', 10), z('GB3', 'est', 10)]),
    90,
  );
});

// Erfundene Aktie mit Zahlungen [Jahr, Betrag, Euro je Einheit]
function mitZahlungen(l, kaeufe) {
  const x = app('2026-12-20');
  x(
    `uebernimm(${JSON.stringify(DATEN)});J0=2024;K=${JSON.stringify(kaeufe)};WERTE.XX2.z=[];const T_=termine;termine=(id)=>id==='XX2'?${JSON.stringify(l)}.map(([j,p,f])=>({ex:j+'-05-01',pay:j+'-05-10',p,dps:p*f,u:'$'})):T_(id)`,
  );
  return x;
}
const kauf = (s, d, art = 'k') => ({ id: d + art, w: 'XX2', s, k: 10, g: 0, d, art });

test('Wachstum: Käufe, Erhöhungen und Wechselkurse ergeben genau den Unterschied zum Vorjahr', () => {
  const x = mitZahlungen(
    [
      [2025, 2, 1],
      [2026, 3, 0.9],
    ],
    [kauf(100, '2024-01-02'), kauf(50, '2025-08-01')],
  );
  const u = x("ursachen(2026).find((q)=>q.id==='XX2')");
  nah(u.kauf, 50 * 2.7);
  nah(u.hoch, 100);
  nah(u.kurs, 100 * 3 * -0.1);
  nah(u.runter, 0);
  nah(u.kauf + u.hoch + u.runter + u.kurs, 150 * 2.7 - 200);
});

test('Wachstum: eine Kürzung zählt nicht für neu gekaufte Stücke, ein Verkauf ist keine Kürzung', () => {
  const l = [
    [2025, 4, 1],
    [2026, 1, 1],
  ];
  let u = mitZahlungen(l, [kauf(10, '2024-01-02'), kauf(90, '2026-01-02')])("ursachen(2026).find((q)=>q.id==='XX2')");
  nah(u.runter, -30);
  nah(u.kauf, 90);
  u = mitZahlungen(l.slice(0, 1), [kauf(10, '2024-01-02'), kauf(10, '2025-09-01', 'v')])(
    "ursachen(2026).find((q)=>q.id==='XX2')",
  );
  nah(u.runter, 0);
  nah(u.kauf, -40);
  // gestrichen, obwohl die Aktien noch da sind
  u = mitZahlungen(l.slice(0, 1), [kauf(10, '2024-01-02')])("ursachen(2026).find((q)=>q.id==='XX2')");
  nah(u.runter, -40);
});

test('Ernstfall: Steuern werden nach der Kürzung neu gerechnet', () => {
  const x = mitDepot();
  x('S.netto=true;E.frei=1000;L_=imJahr(alle(),2026)');
  nah(x('sum(gekuerzt(L_,[],.5))'), x('sum(L_)'));
  // DE1 zahlt 2.000 €, halbiert bleiben 1.000 €, und die sind ganz durch den Pauschbetrag gedeckt
  nah(x("gekuerzt(L_,['DE1'],.5).find((z)=>z.id==='DE1').netto"), 1000);
  nah(x("sum(gekuerzt(L_,['DE1','XX2','GB3'],1))"), 0);
});

test('Monatsgeld zählt genau zwölf Monate', () => {
  const x = mitZahlungen(
    [
      [2025, 12, 1],
      [2026, 24, 1],
    ],
    [kauf(10, '2024-01-02')],
  );
  nah(x("letzteZwoelf(alle(),'2026-05-09')"), 10);
  nah(x("letzteZwoelf(alle(),'2026-05-10')"), 20);
  nah(x("letzteZwoelf(alle(),'2026-12-20')"), 20);
});

test('Wachstum: anders verteilte Zahlungen derselben Höhe sind weder Erhöhung noch Kürzung', () => {
  const x = mitZahlungen([], [kauf(10, '2023-01-02')]);
  x(
    "termine=(id)=>id==='XX2'?[['2025-03-01',1],['2025-09-01',3],['2026-03-01',2],['2026-09-01',2]].map(([d,p])=>({ex:d,pay:d,p,dps:p,u:'$'})):[]",
  );
  const u = x("ursachen(2026).find((q)=>q.id==='XX2')");
  nah(u.hoch, 0);
  nah(u.runter, 0);
});

test('Landkarte: Quote je Jahr aus dem Gewinn dieses Jahres, Verlust und fehlende Jahre', () => {
  const x = app('2026-12-20'),
    d = structuredClone(DATEN);
  const z = (j, b, w = 'USD') => ({
    Aktie: 'Sample Inc',
    'Ex-Tag': `${j}-05-01`,
    Zahltag: `${j}-05-10`,
    Betrag: b,
    Währung: w,
    Status: 'gezahlt',
  });
  d.div = [z(2023, 1), z(2024, 2), z(2025, 3), z(2026, 4)];
  d.aktien[1]['Gewinn je Jahr'] = '2023: 4\n2024: 2,50 $\n2025: -0,13\nEin Hinweis.';
  d.aktien[1]['Gewinn erwartet'] = 5;
  x(`uebernimm(${JSON.stringify(d)});K=[{id:'a',w:'XX2',s:10,k:10,g:0,d:'2022-01-01',art:'k'}]`);
  nah(x("quote('XX2',2023).q"), 0.25);
  nah(x("quote('XX2',2024).q"), 0.8);
  assert.equal(x("quote('XX2',2025).q"), Infinity);
  // für das laufende Jahr zählt der erwartete Gewinn, für ein älteres ohne Angabe nichts
  nah(x("quote('XX2',2026).q"), 0.8);
  x('delete WERTE.XX2.gj[2023]');
  assert.equal(x("quote('XX2',2023)"), null);
  assert.equal(x('WERTE.XX2.gjText'), 'Ein Hinweis.');
  // andere Währung als die Dividende: Umrechnung über den Euro
  x("WERTE.XX2.gj[2024]={v:2,u:'€'}");
  nah(x("quote('XX2',2024).q"), 2 / 1.25 / 2);
});

test('einfache Säulen dürfen nicht auf Höhe null schrumpfen', () => {
  const css = readFileSync(new URL('../css/mosaik.css', import.meta.url), 'utf8');
  assert.match(css, /\.ms i,\n\.sb i \{\n {2}flex: none;/);
  assert.match(css, /\.st i \{\n {2}flex: 0 1 0;/);
});

test('Analyse: Kapitel, Grafiken und Quellen werden aus dem Text gelesen', () => {
  const a = app();
  a(
    `var T = berichtLesen(\`Stand: Mai\n\n# Kurz: Titel: mit Punkt\nEin Satz.\n+ 5 % | mehr\nName | 3 | Text\n- Punkt: Text\n# Zahlen: Reihe\n:jahre Pence | Gewinn | Dividende\n2024 | 10 | 4\n2025 | -5 | 4\n\n2026 | danach\n[Quelle](https://a.de/b)\n[Falle](javascript:alert(1))\`)`,
  );
  assert.equal(a('T.stand'), 'Stand: Mai');
  assert.equal(a(`T.kapitel.map((k) => k.kurz + '/' + k.titel).join()`), 'Kurz/Titel: mit Punkt,Zahlen/Reihe');
  assert.equal(a(`T.kapitel[0].teile.map((t) => t.art).join()`), 'text,fakt,fakt,punkt');
  assert.equal(a(`T.kapitel[1].teile.map((t) => t.art).join()`), 'jahre,fakt,quelle,text');
  assert.equal(a('T.kapitel[1].teile[0].zeilen.length'), 2);
  const bild = a(`TEIL.jahre(T.kapitel[1].teile[0], 'x')`);
  assert.match(bild, /width:100\.0%/);
  assert.match(bild, /width:50\.0%;background-color:var\(--minus\)/);
  assert.match(bild, /−5/);
  assert.equal(a('berichtLesen(undefined).kapitel.length'), 0);
});
test('Analyse: Text aus Airtable kann keinen Code einschleusen', () => {
  const a = app();
  const html = a(
    `berichtLesen('# <b>x</b>: <img src=x onerror=1>\\n<script>1</script>\\n<i> | <u>\\n- <s>: <s>\\n[<b>](https://a.de/)\\n:balken <h1>\\n<h2> | 1 | <h3> | <h4>').kapitel[0].teile.map((t) => TEIL[t.art](t, 'x')).join('')`,
  );
  assert.doesNotMatch(html, /<(script|img|u|s|h1|h2|h4)>/);
});

test('Je eine Aktie: Bestand 1 oder 0, gleiche Rendite je Aktie, echte Käufe unberührt', () => {
  const a = app();
  a(`uebernimm(${JSON.stringify(DATEN)});
    K = [
      { id: 'a', w: 'DE1', s: 7, k: 30, g: 7, d: '2024-02-01', art: 'k' },
      { id: 'b', w: 'DE1', s: 4, k: 42, g: 0, d: '2025-03-01', art: 'k' },
      { id: 'c', w: 'DE1', s: 1, k: 45, g: 0, d: '2025-09-01', art: 'v' },
      { id: 'd', w: 'XX2', s: 3, k: 10, g: 0, d: '2024-02-01', art: 'k' },
      { id: 'e', w: 'XX2', s: 8, k: 11, g: 0, d: '2024-03-01', art: 'k' },
      { id: 'f', w: 'XX2', s: 11, k: 12, g: 0, d: '2025-09-01', art: 'v' },
    ];
    var vorher = JSON.stringify(K), echt = ertrag('DE1', 'k').pz;
    E.eins = true;`);
  assert.equal(a(`gezeigt(() => bestand('DE1'))`), 1);
  assert.equal(a(`gezeigt(() => bestand('XX2'))`), 0);
  assert.equal(a(`gezeigt(() => bestand('XX2', '2025-01-01'))`), 1);
  assert.ok(Math.abs(a(`gezeigt(() => ertrag('DE1', 'k').pz) - echt`)) < 1e-6);
  assert.equal(a('JSON.stringify(K) === vorher'), true);
  assert.equal(
    a(`(() => { try { gezeigt(() => { throw 1; }); } catch (e) {} return JSON.stringify(K) === vorher; })()`),
    true,
  );
  a('E.ziel = 5000; S.ziel = 0');
  assert.equal(a('meinZiel()'), 0);
  a('setzeZiel(5)');
  assert.equal(a('E.ziel + "/" + meinZiel()'), '5000/5');
  // gibt setzeZiel etwas zurück, zeichnet die App nicht neu
  assert.equal(a('setzeZiel(6)'), undefined);
});

test('Neue Aktien: gefundene ohne Kauf stehen auf der Liste, zählen aber nicht im Depot', () => {
  const x = app(),
    d = structuredClone(DATEN);
  d.such = [
    { rid: 'r1', Suchbegriff: 'eins <b>', Status: 'offen' },
    { rid: 'r2', Suchbegriff: 'zwei', Status: 'gefunden', ISIN: 'US0378331005\nDE0007164600' },
  ];
  d.aktien = [
    ...d.aktien,
    {
      Aktie: 'Probe <i>',
      ISIN: 'US0378331005',
      Kurswährung: 'USD',
      Kurs: 100,
      Kurstag: '2026-06-12',
      'Gewinn erwartet': 5,
    },
    { Aktie: 'Zweite', ISIN: 'DE0007164600', Kurswährung: 'EUR', Kurs: 50, Kurstag: '2026-06-12' },
  ];
  const j = x('DIESES');
  d.div = [
    ...d.div,
    {
      ISIN: 'US0378331005',
      'Ex-Tag': j + '-03-01',
      Zahltag: j + '-03-10',
      Betrag: 4,
      Währung: 'USD',
      Status: 'gezahlt',
    },
  ];
  x(`uebernimm(${JSON.stringify(d)});K=[{id:'a',w:'DE1',s:10,k:30,g:0,d:'2025-01-01',art:'k'}]`);
  assert.equal(x('gemerkt().join()'), 'US0378331005,DE0007164600');
  assert.equal(x('aktiv().join()'), 'DE1');
  // ein alter Kurs einer gesuchten Aktie ändert den Kursstand des Depots nicht
  const stand = x('kursText()');
  x("WERTE.DE0007164600.tag='2025-01-02'");
  assert.equal(x('kursText()'), stand);
  assert.ok(Math.abs(x("merkWerte('US0378331005').ren") - 0.04) < 1e-9);
  assert.equal(x("merkWerte('US0378331005').kgv"), 20);
  // netto: volle 26,375 % ohne Pauschbetrag, der Schalter ändert KGV und Ausschüttungsquote nicht
  const aus = x("merkWerte('US0378331005').aus");
  x('S.netto=true');
  assert.ok(Math.abs(x("merkWerte('US0378331005').ren") - 0.04 * (1 - 0.26375)) < 1e-9);
  assert.equal(x("merkWerte('US0378331005').aus"), aus);
  assert.ok(x("S.wert='US0378331005';V.wert(alle())").includes('ohne deinen Pauschbetrag'));
  x('S.netto=false');
  const seite = x('V.suche()');
  assert.ok(seite.includes('wartet auf die Suche') && !seite.includes('<b>eins') && !seite.includes('Probe <i>'));
  for (const id of ['US0378331005', 'DE0007164600']) {
    const w = x(`S.wert='${id}';V.wert(alle())`);
    assert.ok(w.includes('Neue Aktien') && !/NaN|undefined|Infinity/.test(w));
  }
  // nach dem ersten Kauf gehört die Aktie zum Depot
  x("K.push({id:'b',w:'US0378331005',s:1,k:80,g:0,d:'2026-01-02',art:'k'})");
  assert.equal(x('gemerkt().join()'), 'DE0007164600');
  assert.ok(x("S.wert='US0378331005';V.wert(alle())").includes('Bestand'));
});

test('Merkliste: Löschen verträgt schon gelöschte Zeilen, bei anderen Fehlern bleibt die Liste stehen', async () => {
  const x = app();
  x(`uebernimm(${JSON.stringify({
    ...structuredClone(DATEN),
    such: [
      { rid: 'r1', Suchbegriff: 'eins' },
      { rid: 'r2', Suchbegriff: 'zwei' },
    ],
  })});
    zeig=()=>{};var code=404;at=async()=>{const e=Error('x');e.status=code;throw e;}`);
  await x("begriffWeg('r1')");
  assert.equal(x('suchen().map((z)=>z.rid).join()'), 'r2');
  x('code=500');
  await x("begriffWeg('r2')");
  assert.equal(x('suchen().length'), 1);
  assert.equal(x('S.smeld'), 'x');
  assert.equal(x('S.sucht'), 0);
});

test('Umschichten ausgleichen: Käufe im gleichen Verhältnis, gedeckt durch Verkauf und neues Geld', () => {
  const x = app();
  x(`uebernimm(${JSON.stringify(DATEN)});K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-01',art:'k'}];
    var plan=(geld,a,b)=>{PLAN={geld,l:[{id:'v',art:'v',w:'DE1',s:50},{id:'a',art:'k',w:'n1',name:'A',kurs:7,dps:0,mon:[6],s:a},{id:'b',art:'k',w:'n2',name:'B',kurs:90,dps:0,mon:[6],s:b}]}};
    var stueck=()=>PLAN.l.map((q)=>q.s).join()`);
  // zu viel und zu wenig gekauft, mit und ohne neues Geld
  for (const [geld, a, b] of [
    [0, 900, 70],
    [0, 20, 1],
    [5000, 3000, 10],
  ]) {
    x(`plan(${geld},${a},${b})`);
    const vorher = x('stueck()'),
      v = x('planRechnung()');
    x('planAusgleichen()');
    const n = x('planRechnung()'),
      [s, na, nb] = x('stueck()').split(',').map(Number);
    assert.equal(s, 50);
    assert.ok(n.rest >= -0.01 && n.rest < 7, `Rest ${n.rest}`);
    assert.equal(n.erloes + geld - n.steuer, v.erloes + geld - v.steuer);
    const f = (n.kaeufe + n.rest) / v.kaeufe;
    // B kostet 90, A 7: B liegt höchstens ein Stück daneben, A höchstens um denselben Betrag
    assert.ok(Math.abs(nb - b * f) <= 1 && Math.abs(na - a * f) * 7 <= 97);
    assert.ok(Number.isInteger(na) && Number.isInteger(nb));
    // ein zweites Mal ändert sich nichts, Rückgängig stellt den alten Stand her
    assert.equal(x('planAusgleich(planRechnung())'), null);
    x('planZurueck()');
    assert.equal(x('stueck()'), vorher);
  }
  assert.ok(x("S.tab='plan';V.plan()").includes('Käufe ausgleichen'));
  // ohne Verkauf und Geld gibt es nichts zu verteilen, und für je ein Stück muss es reichen
  x('PLAN={geld:0,l:PLAN.l.slice(1)}');
  assert.equal(x('planAusgleich(planRechnung())'), null);
  x('PLAN={...PLAN,geld:50}');
  assert.equal(x('planAusgleich(planRechnung())'), null);
  assert.ok(!x('V.plan()').includes('Käufe ausgleichen'));
});

test('Ansicht: Auto erkennt das Gerät, die eigene Wahl geht vor, schmale Fenster bleiben beim Handy', () => {
  const x = app(),
    g = (gewaehlt, breite, klein, finger) => x(`geraet('${gewaehlt}',${breite},${klein},${finger})`);
  // Handy hochkant und quer, Tablet quer, hochkant und im geteilten Bildschirm, Rechner
  assert.equal(g('auto', 390, 390, true), 'mobil');
  assert.equal(g('auto', 915, 412, true), 'mobil');
  assert.equal(g('auto', 1400, 876, true), 'tablet');
  assert.equal(g('auto', 876, 876, true), 'tablet');
  assert.equal(g('auto', 640, 876, true), 'mobil');
  assert.equal(g('auto', 1920, 1080, false), 'desktop');
  assert.equal(g('mobil', 1400, 876, true), 'mobil');
  assert.equal(g('desktop', 1400, 876, true), 'desktop');
  assert.equal(g('tablet', 390, 390, true), 'mobil');
  // alte Gerätespeicher kennen die Einstellung noch nicht
  assert.equal(g('undefined', 390, 390, true), 'mobil');
});

test('Ansicht: Spalten füllen die Breite, Menü auf dem Desktop an der Seite und auf dem Tablet oben', () => {
  const x = app(),
    m = (art, breite) => x(`masse('${art}',${breite},900,true,800)`);
  for (const tab of ['start', 'analyse'])
    for (const [art, breite] of [
      ['tablet', 1400],
      ['tablet', 1280],
      ['tablet', 876],
      ['desktop', 1920],
      ['desktop', 1120],
      ['tablet', 760],
    ]) {
      x(`S.tab='${tab}'`);
      const l = m(art, breite),
        voll = l.spalten.reduce((a, b) => a + b, 0) + 32 * (l.spalten.length - 1);
      assert.ok(voll <= l.innen && voll > l.innen - 4, `${tab} ${art} ${breite}: ${voll} von ${l.innen}`);
      assert.ok(l.innen + l.seite + 64 <= breite);
      assert.ok(Math.min(...l.spalten) >= 280, `${tab} ${art} ${breite}`);
      assert.equal(l.seite > 0, art === 'desktop');
      assert.equal(l.quer, breite >= 1120);
      assert.equal(12 % l.leisten, 0);
    }
  x("S.tab='analyse'");
  assert.equal(m('desktop', 1920).spalten.length, 3);
  assert.equal(m('tablet', 1400).spalten.length, 3);
  assert.equal(m('tablet', 876).spalten.length, 2);
  // Dashboards haben nur zwei Abschnitte, eine dritte Spalte bliebe leer
  x("S.tab='dash';S.dash='wuchs'");
  assert.equal(m('tablet', 1400).spalten.length, 2);
});

test('Alle Ansichten lassen sich auch für Tablet und Desktop zeichnen', () => {
  const x = mitDepot('2026-06-15');
  for (const [art, breite] of [
    ['tablet', 1400],
    ['tablet', 876],
    ['desktop', 1920],
  ])
    for (const [t, d] of [
      ['start'],
      ['kalender'],
      ['depot'],
      ['ausblick'],
      ['analyse', 'd'],
      ['analyse', 'w'],
      ['wert'],
      ['news'],
      ['suche'],
      ['plan'],
      ...['wuchs', 'geld', 'matrix', 'ernst', 'treppe', 'karte', 'stand'].map((k) => ['dash', k]),
    ]) {
      const h = x(
        `S.tab='${t}';S.ana=S.dash='${d}';S.wert='XX2';LAGE=masse('${art}',${breite},876,true,800);V.${t}(alle())`,
      );
      assert.ok(!/NaN|undefined|Infinity/.test(h), `${art} ${breite} ${t} ${d || ''}`);
      // jedes Bild ist so breit gezeichnet wie seine Spalte
      for (const [, b] of h.matchAll(/class="ku"[^>]* viewBox="0 0 (\d+) /g)) assert.equal(+b, x('LAGE.spalten[0]'));
    }
});

test('Verkaufssteuer: Verluste aus Fonds zählen auch gegen Gewinne aus Aktien, umgekehrt nicht', () => {
  const x = mitDepot('2026-08-01'),
    kauf =
      "{id:'a',w:'DE1',s:100,k:30,g:0,d:'2023-01-02',art:'k'},{id:'b',w:'GB3',s:100,k:50,g:0,d:'2023-01-02',art:'k'}";
  x('WERTE.DE1.z=[];WERTE.GB3.z=[];WERTE.GB3.tf=.3;E.frei=0');
  // Fonds 1.000 Verlust, davon zählen 700. Aktie 2.000 Gewinn.
  x(
    `K=[${kauf},{id:'c',w:'GB3',s:100,k:40,g:0,d:'2025-02-03',art:'v'},{id:'d',w:'DE1',s:100,k:50,g:0,d:'2025-03-03',art:'v'}]`,
  );
  nah(x("sum(verkaufSteuern(alle()),'steuer')"), 1300 * 0.26375);
  // Der Rest geht ins nächste Jahr, aber nur, was noch nicht verrechnet ist
  x(
    `K=[${kauf},{id:'c',w:'GB3',s:100,k:40,g:0,d:'2024-02-03',art:'v'},{id:'d',w:'DE1',s:20,k:50,g:0,d:'2024-03-03',art:'v'},{id:'e',w:'DE1',s:80,k:50,g:0,d:'2025-03-03',art:'v'}]`,
  );
  nah(x("sum(verkaufSteuern(alle()),'steuer')"), (1600 - 300) * 0.26375);
  // Aktie 1.000 Verlust, Fonds 1.000 Gewinn: 700 bleiben steuerpflichtig
  x(
    `K=[${kauf},{id:'c',w:'DE1',s:100,k:20,g:0,d:'2025-02-03',art:'v'},{id:'d',w:'GB3',s:100,k:60,g:0,d:'2025-03-03',art:'v'}]`,
  );
  nah(x("sum(verkaufSteuern(alle()),'steuer')"), 700 * 0.26375);
});

test('Fehlt eine verkaufte Aktie in Airtable, zeichnen auch netto alle Ansichten', () => {
  const x = mitDepot();
  x(
    "K.push({id:'u',w:'XX9',s:10,k:5,g:0,d:'2024-01-02',art:'k'},{id:'v',w:'XX9',s:10,k:9,g:0,d:'2025-01-02',art:'v'});S.netto=true",
  );
  for (const a of ["S.tab='depot';V.depot(alle())", "S.tab='analyse';S.ana='w';V.analyse(alle())"])
    assert.ok(!/NaN|undefined/.test(x(a)), a);
});

test('Ohne einen Kauf und nur mit gesuchten Aktien gibt es weder Fehler noch leere Zahlen', () => {
  const x = mitDepot();
  x("K=[];DATEN.such=[{rid:'r',Suchbegriff:'Muster',ISIN:'DE0007164600',Status:'gefunden'}]");
  for (const g of [false, true])
    for (const t of ['start', 'kalender', 'depot', 'ausblick', 'suche', 'analyse', 'analyse w', 'plan', 'news']) {
      const [tab, ana] = t.split(' '),
        h = x(`S.gesamt=${g};S.tab='${tab}';S.ana='${ana || 'd'}';V.${tab}(alle())`);
      assert.ok(!/NaN|undefined/.test(h), `${t} ${g}`);
    }
  for (const d of x('DASH.map(([k])=>k)'))
    assert.ok(!/NaN|undefined/.test(x(`S.gesamt=false;S.tab='dash';S.dash='${d}';V.dash(alle())`)), d);
});

test('Umschichten ohne Schätzungen für das Kaufjahr zeigt einen Hinweis statt eines Fehlers', () => {
  const x = mitDepot('2026-12-10');
  x("J1=2026;S.tab='plan';PLAN={geld:1000,l:[{id:'p',art:'k',w:'DE1',s:10}]}");
  assert.match(x('V.plan(alle())'), /Für 2027 gibt es noch keine Schätzungen/);
});

test('Monatsgeld: runde Abstände auch bei großen Beträgen, ein Tippfehler lässt die App nicht hängen', () => {
  const x = mitDepot();
  for (const [v, s] of [
    [1, 0.5],
    [4, 1],
    [30, 10],
    [300, 100],
    [600, 250],
    [5000, 1000],
    [90000, 25000],
  ])
    assert.equal(x(`geldStufe(${v})`), s, `${v}`);
  x("WERTE.DE1.z.push(['2027-05-04','2027-05-06',1e12,'s','€']);J1=2027;S.tab='dash';S.dash='geld'");
  assert.ok(x('V.dash(alle())').length < 60000);
});

test('Woher kommt das Geld: Dividenden zählen zur Währung, in der die Firma zahlt', () => {
  const x = mitDepot();
  // Kurs in Euro, Dividende in Dollar
  x("WERTE.DE1.z.forEach((z)=>(z[4]='$'));S.tab='analyse';S.auf='w';S.jahr=2026");
  const g = x(
    "gruppenK(nachZahlwaehrung([{id:'DE1',w:WERTE.DE1,div:0},{id:'GB3',w:WERTE.GB3,div:0}],imJahr(alle(),2026)),'w','div','dg',String)",
  );
  assert.equal(g.map((q) => q.n).join(), 'US-Dollar,Britisches Pfund');
  const f = x("FENSTER.dg('US-Dollar',{J:2026,g:1,P:[{id:'DE1',s:1,w:WERTE.DE1,div:0}],V0:1,L:imJahr(alle(),2026)})");
  assert.equal(f.wert, x('eur(2000/1.25)'));
});

test('Je eine Aktie: kleine Veränderungen gelten nicht als gleich geblieben', () => {
  const x = mitDepot('2026-12-01');
  x(
    "WERTE.DE1.z=[['2025-05-02','2025-05-05',.1,'','€'],['2026-05-04','2026-05-06',.3,'','€']];K=[{id:'a',w:'DE1',s:1,k:30,g:0,d:'2024-01-02',art:'k'}];J0=2025;S.tab='dash';S.dash='wuchs';E.eins=true",
  );
  const h = x('gezeigt(()=>V.dash(alle()))');
  assert.match(h, /wären deine Dividenden 2026 um <b>0,20/);
});

test('Wachstum: Käufe und Verkäufe sind nach ihrem Jahr getrennt und ergeben zusammen genau die Ursache', () => {
  const x = mitZahlungen(
    [
      [2025, 2, 1],
      [2026, 3, 1],
    ],
    [kauf(100, '2024-01-02'), kauf(50, '2025-08-01'), kauf(20, '2026-02-01'), kauf(30, '2026-03-01', 'v')],
  );
  const u = x("ursachen(2026).find((q)=>q.id==='XX2')");
  nah(u.kauf, 40 * 3);
  assert.equal(u.handel.map((h) => `${h.k.d} ${h.v}`).join(), '2025-08-01 150,2026-02-01 60,2026-03-01 -90');
  const f = x("S.wj=2026;FENSTER.wu('kauf',{A:alle()})").inhalt;
  assert.match(f, /Käufe 2025<b>\+150.*Käufe 2026<b>\+60.*Verkäufe 2026<b>− 90/s);
  assert.match(f, /50 Stück, Aug/);
  // auch ohne Gegenstück im anderen Jahr: ganz verkauft, und zum ersten Mal gezahlt
  for (const [l, k, soll] of [
    [[[2025, 4, 1]], [kauf(10, '2024-01-02'), kauf(10, '2025-09-01', 'v')], -40],
    [[[2026, 4, 1]], [kauf(10, '2024-01-02'), kauf(5, '2025-09-01')], 20],
    [[[2025, 4, 1]], [kauf(10, '2024-01-02'), kauf(5, '2025-09-01')], 0],
  ]) {
    const v = mitZahlungen(l, k)("ursachen(2026).find((q)=>q.id==='XX2')");
    nah(v.kauf, soll);
    nah(
      v.handel.reduce((a, h) => a + h.v, 0),
      soll,
    );
  }
});

test('Investiert: je Jahr Käufe minus Verkäufe, zuerst bezahlt aus Netto-Dividenden, der Rest ist neues Geld', () => {
  const x = mitDepot('2026-08-01');
  x(
    "for (const w of Object.values(WERTE)) w.z=[];E.frei=1000;WERTE.DE1.z=[['2025-05-02','2025-05-05',4,'','€'],['2026-05-04','2026-05-06',30,'','€'],['2026-11-04','2026-11-06',9,'','€']]",
  );
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:5,d:'2024-01-02',art:'k'},{id:'b',w:'GB3',s:10,k:50,g:0,d:'2025-02-03',art:'k'},{id:'c',w:'DE1',s:50,k:70,g:0,d:'2025-08-03',art:'v'},{id:'d',w:'GB3',s:100,k:40,g:0,d:'2025-09-03',art:'k'}]",
  );
  const R = x('investiert(alle())'),
    [a, b, c] = R;
  assert.equal(R.map((q) => q.y).join(), '2024,2025,2026');
  assert.deepEqual([a.kauf, a.verkauf, a.saldo, a.div, a.neu], [3000, 0, 3000, 0, 3000]);
  // 2025: 400 € Dividende, vom Pauschbetrag gedeckt. Verkauf 3.500 € mit 1.997,50 € Gewinn, davon sind noch 600 € frei.
  assert.deepEqual([b.kauf, b.verkauf, b.saldo], [4500, 3500, 1000]);
  nah(b.div, 400);
  nah(b.steuer, (1997.5 - 600) * 0.26375);
  nah(b.neu, 1000 + b.steuer - 400);
  nah(b.ausDiv + b.neu, b.saldo + b.steuer);
  // 2026: nichts gekauft, nur die schon gezahlte Dividende zählt, und sie blieb übrig
  nah(c.div, 1000 + 500 * 0.73625);
  nah(c.neu, -c.div);
  nah(c.ausDiv, 0);
  // unabhängig vom Schalter Brutto/Netto
  x('S.netto=true');
  nah(x('investiert(alle())')[2].div, c.div);
  x("S.tab='dash';S.dash='invest';S.fj='2026'");
  assert.match(x('V.dash(alle())'), /Nicht wieder angelegt.*2026 hast du nichts gekauft oder verkauft/s);
  x("S.fj=''");
  assert.match(x('V.dash(alle())'), /Reingeflossen seit 2024.*4\.000.*gekauft 3\.000.*verkauft 3\.500/s);
});

test('Depotstand: Anfang und Ende jedes Jahres, dazwischen Käufe, Verkäufe und Kurse', () => {
  const x = mitDepot('2026-08-01');
  x(
    "for (const w of Object.values(WERTE)) Object.assign(w,{tk:'',tl:null,einzel:[],alt:0,tag:'2026-07-31'});WERTE.DE1.je={2024:40,2025:60};WERTE.DE1.kurs=70;WERTE.GB3.je={2025:45};WERTE.GB3.kurs=50",
  );
  x(
    "K=[{id:'a',w:'DE1',s:100,k:30,g:5,d:'2024-01-02',art:'k'},{id:'b',w:'GB3',s:10,k:50,g:0,d:'2025-02-03',art:'k'},{id:'c',w:'DE1',s:50,k:70,g:0,d:'2025-08-03',art:'v'},{id:'d',w:'GB3',s:10,k:40,g:0,d:'2026-02-03',art:'k'}]",
  );
  const R = x('staende(alle())'),
    werte = R.map((q) => [q.y, q.anfang, q.kauf, q.verkauf, Math.round(q.gewinn + q.steuer), q.ende].join(' '));
  // 2025: 50 Stück zu 60 und 10 zu 45 am Ende, 500 gekauft, 3.500 verkauft, der Rest sind Kurse
  assert.deepEqual([...werte], ['2024 0 3000 0 1000 4000', '2025 4000 500 3500 2450 3450', '2026 3450 400 0 650 4500']);
  // heute stimmt mit dem Reiter Depot überein, jeder Anfang ist das Ende davor
  nah(R.at(-1).ende, x("sum(aktiv().map((i) => pos(i)), 'v')"));
  // die Kurve geht durch dieselben Werte und springt am Kauftag
  const P = x("standVerlauf(alle(), TAG('2024-01-02'), TAG(heute), 7).map(([t, v]) => [TAGNAME(t), v])"),
    am = (d) => P.find((p) => p[0] === d)[1];
  nah(am('2024-01-02'), 3000);
  nah(am('2024-12-31'), 4000);
  nah(am('2025-12-31'), 3450);
  nah(am('2026-08-01'), 4500);
  // neues Geld und Dividenden wie unter „Investiert“, zusammen mit dem Gewinn ergeben sie immer den Depotwert
  x("WERTE.DE1.z=[['2025-05-02','2025-05-05',4,'','€'],['2026-05-04','2026-05-06',30,'','€']]");
  const Q = x('staende(alle())'),
    I = x('investiert(alle())');
  Q.forEach((q, i) => {
    nah(q.neu, I[i].neu);
    nah(q.div, I[i].div);
    nah(q.anfang + q.neu + q.div + q.gewinn, q.ende);
    nah(q.N + q.D + q.G, q.ende);
  });
  assert.ok(Q[1].div > 0 && Q[1].steuer > 0);
  // an jedem Jahresende steht die Kurve bei denselben Teilen
  const V = x("standVerlauf(alle(), TAG('2024-01-02'), TAG(heute), 7).map(([t, ...r]) => [TAGNAME(t), ...r])");
  for (const q of Q) {
    const [, v, neu, div] = V.find((p) => p[0] === (q.y === 2026 ? '2026-08-01' : `${q.y}-12-31`));
    nah(v, q.ende);
    nah(neu, q.N);
    nah(div, q.D);
  }
  const teile = (...a) => ({ ...x(`standTeile(${a})`) });
  assert.deepEqual(teile(100, 50, 20), { n: 50, d: 20, gewinn: 30, verlust: 0 });
  assert.deepEqual(teile(60, 50, 20), { n: 50, d: 20, gewinn: 0, verlust: 10 });
  assert.deepEqual(teile(60, -10, 30), { n: 0, d: 20, gewinn: 40, verlust: 0 });
  assert.deepEqual(teile(60, -50, 30), { n: 0, d: 0, gewinn: 60, verlust: 0 });
  // Pfeile von Jahresende zu Jahresende mit der Veränderung in Prozent, das erste Jahr hat keinen
  x("S.tab='dash';S.dash='stand';S.sj=''");
  const bild = x('V.dash(alle())');
  assert.deepEqual(
    [...bild.matchAll(/data-v="sd\|(\d+)"/g)].map((m) => m[1]),
    ['2025', '2026'],
  );
  assert.match(bild, /<text[^>]*>− 14\u00a0%<.*<text[^>]*>\+30\u00a0%</s);
  // das Fenster dahinter: Betrag, Teile und Gewinn je Aktie.
  const f = x("FENSTER.sd('2025', { A: alle() })");
  assert.match(f.wert, /^− 13,[78]\u00a0%$/);
  assert.match(
    f.inhalt,
    /Ende 2024.*4\.000.*Ende 2025.*3\.450.*Veränderung.*− 550.*Neues Geld.*Aus Dividenden.*Wertgewinn.*Zusammen.*− 550/s,
  );
  const je = [...f.inhalt.matchAll(/<b>([+−] ?[\d.]+)\u00a0€<\/b>/g)].map(
    (m) => +m[1].replace('− ', '-').replace('.', ''),
  );
  // gerundet auf ganze Euro
  assert.ok(je.length > 1 && Math.abs(je.reduce((a, b) => a + b, 0) - Q[1].gewinn - Q[1].steuer) < 1.5);
  assert.ok(x("FENSTER.sd('unsinn', { A: alle() })").inhalt.length > 0);
  // jede Zeile hat ihr Fenster, und die Liste darin ergibt die Zeile
  x("S.sj='2025'");
  const zeilen = [...x('V.dash(alle())').matchAll(/<button class="zeile[^"]*" data-a="det" data-v="(sz\|[^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(
    [...new Set(zeilen)].sort(),
    ['a', 'd', 'e', 'g', 'k', 'n', 's', 'v'].map((k) => `sz|${k}-2025`),
  );
  const f2 = (k) => x(`FENSTER.sz('${k}-2025', { A: alle() })`),
    betraege = (h) =>
      [...h.matchAll(/<b>([+−]? ?[\d.,]+)\u00a0€<\/b>/g)].map(
        (m) => +m[1].replace('− ', '-').replaceAll('.', '').replace(',', '.'),
      ),
    zus = (h) => betraege(h).reduce((a, b) => a + b, 0);
  assert.match(f2('k').inhalt, /3\. Feb 2025, 10 Stück zu 50,00/);
  assert.equal(zus(f2('k').inhalt), 500);
  assert.match(f2('v').inhalt, /3\. Aug 2025, 50 Stück zu 70,00/);
  assert.equal(zus(f2('v').inhalt), 3500);
  assert.equal(zus(f2('a').inhalt), 4000);
  assert.equal(zus(f2('e').inhalt), 3450);
  nah(zus(f2('d').inhalt.split('Nach Aktie')[0]), Q[1].div);
  assert.ok(Math.abs(zus(f2('s').inhalt) - Q[1].steuer) < 1);
  assert.ok(Math.abs(zus(f2('g').inhalt) - Q[1].gewinn - Q[1].steuer) < 1.5);
  // Einzelheiten einer Aktie: 2.500 am Ende und 3.500 aus dem Verkauf, minus 4.000 am Anfang
  assert.equal(x("standJe(staende(alle()), 2025).find((q) => q.id === 'DE1').g"), 2500);
  assert.match(x("FENSTER.sg('2025-DE1', { A: alle() })").wert, /^\+2\.500/);
  // ohne Jahr geht es um die ganze Zeit, Unsinn führt zu keinem Fehler
  for (const v of ['k-', 'd-', 'g-', 'n-', 's-', 'e-', 'a-', 'x-9999', ''])
    assert.ok(!/NaN|undefined/.test(JSON.stringify(x(`FENSTER.sz('${v}', { A: alle() })`))));
  // fehlt ein Kurs ganz, sagt die Ansicht das und rechnet die Aktie nicht mit
  x("S.tab='dash';S.dash='stand';S.sj='2025'");
  const h = x('V.dash(alle())');
  assert.match(h, /Depotwert Ende 2025.*3\.450.*Anfang 2025 waren es 4\.000.*Was steckte Ende 2025 drin/s);
  assert.match(h, /data-a="sjz" data-v="2024" aria-pressed="false".*data-v="2025" aria-pressed="true"/s);
  x("S.sj=''");
  assert.match(x('V.dash(alle())'), /Depotwert heute.*4\.500.*Seit deinem ersten Kauf im Januar 2024/s);
  x("WERTE.GB3.kurs=0;WERTE.GB3.je={};K.forEach((k)=>{if(k.w==='GB3')k.k=0})");
  assert.match(x('V.dash(alle())'), /Ohne Kurs und deshalb nicht dabei: /);
  assert.ok(!/NaN|undefined|Infinity/.test(x('V.dash(alle())')));
});

test('Vergleich nach Verkauf: der Index zahlt Steuern auf die Vorabpauschale und auf den Verkauf', () => {
  const x = mitDepot('2026-08-01'),
    d = structuredClone(DATEN),
    satz = 0.26375;
  d.vgl = [
    {
      Index: 'Testindex',
      ETF: 'Test-ETF',
      Kurse:
        '2024-12-30: 100\n2025-01-02: 100\n2025-12-31: 110\n2026-01-02: 110\n2026-05-05: 120\n2026-05-07: 120\n2026-07-31: 150',
    },
  ];
  x(`uebernimm(${JSON.stringify(d)});WERTE.DE1.z=[];E.frei=0;S.netto=true`);
  // Kauf im März 2025, damit zählen für 2025 zehn Zwölftel der Vorabpauschale
  const kurs = x("standAm(INDEX[0].l,TAG('2025-03-03'))"),
    s0 = 3000 / kurs,
    vp = ((100 * 0.7 * 0.0253) / 1) * (10 / 12),
    vorab = s0 * vp * 0.7 * satz;
  x("K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-03-03',art:'k'}]");
  const r = x("indexLauf(INDEX[0],[[TAG('2025-03-03'),-3000]],true)");
  // die Vorabsteuer wird aus dem ETF bezahlt, auch dieser Verkauf kostet Steuern
  const raus1 = vorab / (110 - (110 - kurs - vp) * 0.7 * satz),
    s1 = s0 - raus1;
  nah(r.v, s1 * 150);
  nah(r.steuer, s1 * (150 - kurs - vp) * 0.7 * satz);
  nah(r.bisher, vorab + raus1 * (110 - kurs - vp) * 0.7 * satz);
  // die zeitgewichtete Rendite verliert genau den Anteil, den die Steuer kostet
  nah(r.bleibt[2026], s1 / s0);
  // Mit großem Pauschbetrag fällt nirgends Steuer an, dann ist netto wie brutto
  x('E.frei=1e6');
  nah(x("indexVergleich('g')")[1].verkauft.rest, s0 * 150);
  // Das Depot rechnet wie der gedachte Verkauf auf der Aktienseite
  x('E.frei=1000');
  const p = x("probeVerkauf('DE1')"),
    [{ verkauft: ich }] = x("indexVergleich('g')");
  nah(ich.steuer, p.steuer);
  nah(ich.ges, p.ges);
  nah(ich.pz, p.pz);
  nah(ich.geld ?? 0, p.pa ?? 0);
  // steht nur netto und nur beim Vergleich seit Beginn
  const da = /Heute alles verkauft und versteuert/;
  x("S.tab='analyse';S.ana='w';S.vgl='g'");
  // unter jeder der beiden Methoden einmal
  assert.equal(x('V.analyse(alle())').split('Heute alles verkauft und versteuert').length, 3);
  assert.match(x('V.analyse(alle())'), da);
  x("S.vgl='j'");
  assert.doesNotMatch(x('V.analyse(alle())'), da);
  x("S.vgl='g';S.netto=false");
  assert.doesNotMatch(x('V.analyse(alle())'), da);
});

test('Vergleich mit dem Index: netto zahlt auch der Index laufende Steuern, brutto nicht', () => {
  const x = mitDepot('2026-08-01'),
    d = structuredClone(DATEN);
  d.vgl = [{ Index: 'Testindex', ETF: 'Test-ETF', Kurse: '2024-12-30: 100\n2025-12-31: 120\n2026-07-31: 150' }];
  x(
    `uebernimm(${JSON.stringify(d)});E.frei=0;K=[{id:'a',w:'DE1',s:100,k:30,g:0,d:'2025-01-02',art:'k'}];WERTE.DE1.z=[]`,
  );
  const v = () => x("indexVergleich('g')")[1],
    brutto = v();
  nah(brutto.v, (3000 * 150) / x("standAm(INDEX[0].l,TAG('2025-01-02'))"));
  x('S.netto=true');
  const netto = v();
  assert.ok(netto.bisher > 0 && netto.v < brutto.v - 1 && netto.geld < brutto.geld && netto.zeit < brutto.zeit);
  nah(
    netto.v / brutto.v,
    Object.values(netto.je).reduce((a, f) => a * f, 1) / Object.values(brutto.je).reduce((a, f) => a * f, 1),
  );
  // ohne steuerpflichtigen Ertrag kein Unterschied
  x('E.frei=1e6');
  nah(v().v, brutto.v);
});

test('Gedachter Verkauf: Dividenden mit vergangenem Ex-Tag zählen mit, auch wenn sie erst noch kommen', () => {
  const x = mitDepot('2026-08-01');
  x(
    "S.netto=true;E.frei=0;WERTE.DE1.tag='2026-07-31';WERTE.DE1.z=[['2026-07-30','2026-08-20',1,'','€'],['2026-08-10','2026-08-25',9,'','€']]",
  );
  const p = x("probeVerkauf('DE1')"),
    netto = 100 * 0.73625;
  nah(p.offen, netto);
  nah(p.ges, 2000 - p.steuer + netto);
  x("S.wert='DE1'");
  assert.match(x('V.wert(alle())'), /Schon sichere Dividenden netto.*\+73,6.*Schon sicher sind Dividenden/s);
  // steht der letzte Kurs noch vor dem Ex-Tag, steckt die Dividende im Kurs
  x("WERTE.DE1.tag='2026-07-29'");
  nah(x("probeVerkauf('DE1')").offen, 0);
  // beim Total Return seit Kauf zählen weiter nur gezahlte
  nah(x("ertrag('DE1','k').div"), 0);
});

test('Zeitgewichtet: Zeitpunkt und Höhe der Käufe zählen nicht, Dividenden und Steuern schon', () => {
  const x = mitDepot('2026-08-01');
  x(
    "WERTE.DE1.z=[['2025-06-02','2025-06-05',3,'','€'],['2026-05-04','2026-05-06',2,'','€']];WERTE.DE1.je={2024:30,2025:40};WERTE.DE1.alt=0;E.frei=0",
  );
  const kette = (k, netto) => {
    x(`S.netto=${netto};K=${JSON.stringify(k)}`);
    return Object.values(x("zeitDepot(['DE1'],grundlage(),'2024-12-31')")).reduce((a, f) => a * f, 1);
  };
  const k = (s, d, art = 'k', p = 40) => ({ id: d + art, w: 'DE1', s, k: p, g: 0, d, art });
  const klein = kette([k(10, '2024-12-31', 'k', 30)], false),
    viel = kette([k(10, '2024-12-31', 'k', 30), k(5000, '2025-12-31')], false),
    k1 = x("standAm(kursreihe('DE1'),TAG('2025-06-02'))"),
    k2 = x("standAm(kursreihe('DE1'),TAG('2026-05-04'))");
  nah(klein, (50 / 30) * (1 + 3 / k1) * (1 + 2 / k2));
  nah(viel, klein);
  nah(kette([k(10, '2024-12-31', 'k', 30)], true), (50 / 30) * (1 + (3 * 0.73625) / k1) * (1 + (2 * 0.73625) / k2));
  // eine Pause ohne Aktien zählt nicht mit, die Steuer auf den Verkauf schon
  const pause = kette([k(10, '2024-12-31', 'k', 30), k(10, '2025-12-31', 'v'), k(7, '2026-07-01', 'k', 45)], true);
  nah(pause, (40 / 30) * (1 + (3 * 0.73625) / k1) * (1 - (100 * 0.26375) / 400) * (50 / 45));
  // eine Abspaltung kostet nichts, ihr Wert ist Ertrag
  x("WERTE.GB3.von='DE1';WERTE.GB3.z=[];WERTE.GB3.je={};WERTE.DE1.z=[]");
  const ab = kette(
    [k(10, '2024-12-31', 'k', 30), { id: 'g', w: 'GB3', s: 10, k: 0, g: 0, d: '2025-12-31', art: 'k' }],
    false,
  );
  nah(ab, (50 / 30) * 1 + x('WERTE.GB3.kurs') / 30);
});

test('Rechenbeispiel: beide Methoden gehen auf, brutto, netto und nach dem Verkauf', () => {
  const x = mitDepot('2026-08-01'),
    satz = 0.26375;
  const b = x('beispiel(false)'),
    n = x('beispiel(true)');
  nah(b.ende, 19530);
  nah(b.ges, 4030);
  nah(10000 * (1 + b.geld) ** 2 + 5500 * (1 + b.geld), b.ende);
  nah((1 + b.zeit) ** 2, (57.75 / 50) * (63 / 55));
  nah(b.etf.ende, 18150);
  // netto: 550 € Dividende minus Steuer wird angelegt, am Ende stimmt Kursgewinn plus Dividenden mit dem Gewinn überein
  nah(n.neu, (550 * (1 - satz)) / 55);
  nah(n.kurs + 550 * (1 - satz) + n.s * 3 * (1 - satz), n.ges);
  nah(10000 * (1 + n.geld) ** 2 + 5500 * (1 + n.geld), n.ende);
  // Verkauf: Aktien ganz, ETF zu 70 % steuerpflichtig
  nah(n.rest, n.ende - n.kurs * satz);
  nah(n.etf.rest, 18150 - 2650 * 0.7 * satz);
  nah(10000 * (1 + n.etf.geldV) ** 2 + 5500 * (1 + n.etf.geldV), n.etf.rest);
  // Regler
  assert.match(x('methodeZins(0.149)'), /Passt: 14,9/);
  assert.match(x('methodeZins(0.1)'), /Zu wenig/);
  assert.match(x('methodeZins(0.2)'), /Zu viel/);
  // jedes Fenster lässt sich zeichnen, der gedachte Verkauf lässt den Schalter stehen
  for (const netto of [false, true])
    for (const m of ['geld', 'zeit', 'verkauf']) {
      const f = x(`S.netto=${netto};FENSTER.mth('${m}')`);
      assert.ok(!/NaN|undefined|Infinity/.test(Object.values(f).join()), m);
      assert.equal(x('S.netto'), netto);
    }
});

test('Tageskurse: Feiertage, Währung am Tag, Abweichung vom Schlusskurs und keine Schätzung', () => {
  const x = app('2026-08-01'),
    d = structuredClone(DATEN),
    tag = (i) => new Date(Date.parse('2025-01-06T12:00Z') + i * 864e5).toISOString().slice(0, 10),
    kurse = [];
  // Montag, 6.1.2025: 50, dann jeden Werktag plus 0,1. Der erste Freitag ist Feiertag.
  for (let i = 0, k = 50; tag(i) <= '2026-07-31'; i++)
    if (new Date(tag(i)).getUTCDay() % 6) kurse.push(i === 4 ? '-' : (k += 0.1).toFixed(1));
  d.aktien[0] = {
    ...d.aktien[0],
    Kurs: +kurse.at(-1),
    Kurstag: '2026-07-31',
    Tageskurse: `2025-01-06 ${kurse.join(' ')}`,
  };
  x(`uebernimm(${JSON.stringify(d)});WERTE.DE1.z=[];E.frei=0`);
  const am = (t) => x(`standAm(kursreihe('DE1'),TAG('${t}'))`);
  nah(am('2025-01-09'), 50.4);
  // Feiertag und Wochenende: letzter Schlusskurs, Montag geht es weiter
  nah(am('2025-01-10'), 50.4);
  nah(am('2025-01-12'), 50.4);
  nah(am('2025-01-13'), 50.5);
  nah(am('2026-08-01'), +kurse.at(-1));
  const kette = (k) => {
    x(`S.netto=false;K=${JSON.stringify(k)}`);
    return Object.values(x("zeitDepot(['DE1'],grundlage(),'2025-01-08')")).reduce((a, f) => a * f, 1);
  };
  const k = (s, d, p, art = 'k') => ({ id: d + art, w: 'DE1', s, k: p, g: 0, d, art }),
    ende = +kurse.at(-1);
  // günstiger als zum Schlusskurs gekauft: gerechnet wird ab dem echten Kaufpreis
  nah(kette([k(10, '2025-01-09', 42)]), ende / 42);
  // Nachkauf und Verkauf zum Schlusskurs ändern nichts, ein besserer Verkaufspreis schon
  nah(kette([k(10, '2025-01-09', 42), k(500, '2025-01-13', 50.5)]), ende / 42);
  nah(kette([k(10, '2025-01-09', 42), k(10, '2025-01-13', 63, 'v')]), 63 / 42);
  assert.match(x('kursWort()'), /mit den Schlusskursen dieses Tages/);
  assert.doesNotMatch(x('kursWort()'), /geschätzt/);
  x("K.push({id:'z',w:'GB3',s:1,k:5,g:0,d:'2025-02-03',art:'k'})");
  assert.match(x('kursWort()'), /Für Probe plc fehlen Tageskurse/);
  // Fremdwährung: Kurs und Wechselkurs desselben Tages
  x(
    "FX_ALT.$=verlauf('2025-01-06: 1.25\\n2025-01-07: 1\\n2025-01-08: 2');FX.$=0.5;WERTE.GB3.u='$';WERTE.GB3.tl=0;WERTE.GB3.tk='2025-01-06'+' 10'.repeat(30)",
  );
  assert.deepEqual([...x('tageskurse(WERTE.GB3).slice(0,3).map((p)=>+p[1].toFixed(4))')], [8, 10, 5]);
  x("WERTE.GB3.tl=0;WERTE.GB3.tk='2025-01-06 10 10'");
  assert.equal(x('tageskurse(WERTE.GB3).length'), 0);
  // ohne Tageskurse zählt auch ein einzeln eingetragener Kurs
  d.aktien[1].Jahresendkurse = '2025-03-03: 7\n2025: 9';
  x(`uebernimm(${JSON.stringify(d)});K=[]`);
  const zwei = x('Object.values(WERTE)[1]');
  assert.equal(zwei.einzel.length, 1);
  assert.ok(
    x(
      '(()=>{const [i,w]=Object.entries(WERTE)[1];return Math.abs(standAm(kursreihe(i),TAG("2025-03-03"))-w.einzel[0][1])<1e-9&&w.je[2025]>0&&!("03-0" in w.je)})()',
    ),
  );
});

test('Fremdes HTML aus Airtable landet nirgends als echtes Element', () => {
  const x = mitDepot('2026-08-01'),
    d = structuredClone(DATEN),
    boese = `"'><b class=boese>`;
  for (const a of d.aktien)
    for (const f of [
      'Aktie',
      'Branche',
      'Angebotstext',
      'Hinweis',
      'Geschäft',
      'Geschäftsmodell',
      'Analyse',
      'Größe',
      'Gewinnart',
      'WKN',
    ])
      a[f] = (a[f] || 'Text') + boese;
  for (const z of d.div) z.Aktie += boese;
  d.news = [
    {
      ISIN: 'DE1',
      Meldungen: ['2026-07-31', 'Zahlen', 'Quelle', 'Titel', 'https://x.de/']
        .map((t, i) => (i ? t + boese : t))
        .join('\t'),
    },
  ];
  d.such = [{ Suchbegriff: 'Wort' + boese, Status: 'offen', rid: 'rec1' }];
  d.vgl = [{ Index: 'Index' + boese, ETF: 'ETF' + boese, Kurse: '2024-01-01: 1\n2026-07-31: 2' }];
  x(`uebernimm(${JSON.stringify(d)});S.wert='DE1';S.bk=0`);
  for (const tab of ['start', 'kalender', 'depot', 'analyse', 'ausblick', 'wert', 'bericht', 'news', 'suche'])
    for (const netto of [false, true]) {
      const h = x(`S.tab='${tab}';S.netto=${netto};S.ana='w';V['${tab}'](alle())`);
      assert.ok(h.length > 50, tab);
      assert.ok(!h.includes('<b class=boese'), tab);
    }
  assert.match(x("S.tab='depot';V.depot(alle())"), /boese/);
});

test('Matrix: Ein Monat zeigt je Firma die Summe, größte zuerst, zusammen den Betrag der Kachel', () => {
  const x = mitDepot('2026-08-01');
  for (const netto of [false, true]) {
    x(`S.netto=${netto}`);
    const monate = x('[...new Set(alle().map((z) => z.pay.slice(0, 7)))]');
    assert.ok(monate.length > 1);
    for (const m of monate) {
      const q = x(`monatFirmen(alle(),'${m}')`),
        soll = x(`alle().filter((z) => z.pay.startsWith('${m}'))`);
      nah(
        q.v,
        soll.reduce((a, z) => a + z.v, 0),
      );
      assert.equal(q.inhalt.match(/class="bz"/g).length, new Set(soll.map((z) => z.id)).size);
      for (const id of new Set(soll.map((z) => z.id)))
        assert.ok(q.inhalt.includes(x(`eur(${soll.filter((z) => z.id === id).reduce((a, z) => a + z.v, 0)})`)));
    }
  }
  assert.match(x("monatFirmen(alle(),'1999-01').inhalt"), /keine Zahlungen/);
});

test('Die Schutzregeln der Seite erlauben nur diese eine Airtable-Base', () => {
  const csp = lies('index.html').match(/Content-Security-Policy" content="([^"]+)/)[1],
    basis = lies('js/daten.js').match(/BASIS = '(\w+)'/)[1];
  assert.match(csp, /^default-src 'none'; script-src 'self';/);
  assert.equal(csp.match(/connect-src ([^;]+)/)[1], `'self' https://api.airtable.com/v0/${basis}/`);
});

test('Speicher: Eingaben und Airtable-Daten getrennt, der alte gemeinsame Eintrag wird übernommen', () => {
  const x = mitDepot('2026-08-01'),
    sp = (k) => x(`SP['${k}']`);
  x(`var SP={},GESCHRIEBEN=[],VOLL='';
    localStorage.getItem=(k)=>SP[k]??null;
    localStorage.setItem=(k,v)=>{if(k===VOLL)throw Error('voll');SP[k]=v;GESCHRIEBEN.push(k)}`);
  x('merke();merke()');
  assert.equal(x('GESCHRIEBEN.join()'), 'dividenden-v1,dividenden-daten,dividenden-v1');
  assert.ok(!('DATEN' in JSON.parse(sp('dividenden-v1'))));
  // alter Eintrag ohne eigenen Platz für die Daten
  const alt = { ...JSON.parse(sp('dividenden-v1')), DATEN };
  x("delete SP['dividenden-daten'];DATEN=null;WERTE={};abgelegt=null");
  x(`datenLesen(${JSON.stringify(alt)}.DATEN)`);
  assert.equal(x('WERTE.DE1.n'), 'Muster AG');
  x('merke()');
  assert.equal(JSON.parse(sp('dividenden-daten')).aktien.length, DATEN.aktien.length);
  // beim nächsten Start kommen sie von dort und werden nicht gleich wieder geschrieben
  x('DATEN=null;WERTE={};abgelegt=null;datenLesen();GESCHRIEBEN=[];merke()');
  assert.equal(x('GESCHRIEBEN.join()'), 'dividenden-v1');
  assert.equal(x('WERTE.DE1.n'), 'Muster AG');
  // zu wenig Platz für die Daten: Die Eingaben sind trotzdem gesichert
  x(`VOLL='dividenden-daten';uebernimm(${JSON.stringify(DATEN)});merke()`);
  assert.match(x('speicher'), /^Deine Eingaben sind gespeichert/);
});

test('Eine Abfrage ohne Antwort zählt als fehlende Verbindung', () => {
  const x = mitDepot('2026-08-01');
  assert.ok(
    x("ohneNetz(Object.assign(Error('x'),{name:'TimeoutError'}))&&ohneNetz(new TypeError('x'))&&!ohneNetz(Error('x'))"),
  );
  assert.equal(x("[0,1,2,3,4].map((t)=>abTag([[1,'a'],[3,'b']],t)).join()"), '0,0,1,1,2');
});
