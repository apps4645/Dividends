// Öffnet die echte App in Chrome und bedient ihre Fenster wie ein Mensch. Airtable ist nachgebildet, die Daten sind erfunden.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import test from 'node:test';
import { DATEN } from './laden.mjs';

const CHROME = [
  process.env.CHROME,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p));
const WURZEL = new URL('../', import.meta.url).pathname,
  ART = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

// Läuft im Browser, vor der App: Uhr, Speicher und Airtable
function vorher(daten) {
  const Echt = Date;
  let jetzt = new Echt('2026-06-15T12:00').getTime();
  window.Date = class extends Echt {
    constructor(...a) {
      a.length ? super(...a) : super(jetzt);
    }
    // läuft weiter, weil die App daraus Kennungen bildet
    static now() {
      return jetzt++;
    }
  };
  const FELDER = { Aktien: 'aktien', Dividenden: 'div', Wechselkurse: 'fx' };
  window.GESENDET = [];
  window.fetch = async (url, o = {}) => {
    const u = String(url),
      gut = (x) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
    if (!u.includes('api.airtable.com')) return new Response('{}', { status: 404 });
    if (o.method && o.method !== 'GET') {
      const b = o.body ? JSON.parse(o.body) : {};
      window.GESENDET.push([o.method, b.records?.[0]?.fields || b.fields || null]);
      return gut({ records: [{ id: 'recNeu', fields: {} }], id: 'recNeu' });
    }
    const name = Object.keys(FELDER).find((n) => u.includes(n));
    return gut({ records: (daten[FELDER[name]] || []).map((fields, i) => ({ id: 'rec' + i, fields })) });
  };
  localStorage.clear();
  // Entsperrung des Geräts: Attrappe, JA steuert, ob der Nutzer sich bestätigt
  window.JA = true;
  const schluessel = async () => {
    if (!window.JA) throw new DOMException('abgebrochen', 'NotAllowedError');
    const daten = new Uint8Array(37).fill(5).buffer;
    return {
      rawId: new Uint8Array([1, 2, 3]).buffer,
      response: { authenticatorData: daten, getAuthenticatorData: () => daten },
    };
  };
  Object.defineProperty(navigator, 'credentials', { value: { create: schluessel, get: schluessel } });
  window.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: async () => true };
}
// Läuft im Browser, nach der App. Jede Prüfung meldet true oder den gefundenen Wert.
async function pruefungen() {
  const E = {},
    d = document.querySelector('#d'),
    q = (s) => document.querySelector(s),
    ruhe = () => new Promise((r) => setTimeout(r, 30)),
    tippe = (s, v) => {
      q(s).value = v;
      q(s).dispatchEvent(new Event('input', { bubbles: true }));
    },
    ab = (s) => q(s).requestSubmit(),
    auf = (n) => Object.keys(WERTE).find((id) => WERTE[id].n === n);
  const pruef = (n, x) => (E[n] = x);
  await ruhe();

  // Einstellungen: Schlüssel eintragen lädt die Daten
  einst();
  pruef('Einstellungen offen', d.open && !!q('#ef'));
  tippe('#eto', 'patErfunden');
  tippe('#efr', '2000');
  ab('#ef');
  for (let i = 0; i < 40 && !(DATEN && TZEIT); i++) await ruhe();
  pruef('Daten geladen', Object.keys(WERTE).length === 3);
  pruef('Pauschbetrag übernommen', window.eval('E.frei') === 2000);
  pruef('Fenster zu', !d.open);

  // Kauf eintragen
  kauf();
  q('#fw').value = auf('Muster AG');
  tippe('#fs', '0');
  ab('#kf');
  pruef('Stück 0 abgelehnt', d.open && /Stückzahl/.test(q('#ff').textContent) && K.length === 0);
  tippe('#fs', '1.000');
  tippe('#fk', '30,50');
  q('#fd').value = '2026-06-16';
  ab('#kf');
  pruef('Zukunft abgelehnt', d.open && /Zukunft/.test(q('#ff').textContent) && K.length === 0);
  q('#fd').value = '2026-06-15';
  ab('#kf');
  pruef('Kauf gespeichert', !d.open && K.length === 1 && K[0].s === 1000 && K[0].k === 30.5);
  for (let i = 0; i < 40 && !GESENDET.length; i++) await ruhe();
  pruef('Kauf an Airtable', GESENDET[0]?.[1]?.['Stückzahl'] === 1000 || GESENDET);
  await ruhe();

  // Bestand für alles Weitere festlegen, der Abgleich ist erledigt
  K = [{ id: 'a', w: auf('Muster AG'), s: 100, k: 30, g: 0, d: '2025-01-01', art: 'k', rid: 'rec1' }];
  kauf();
  q('#fw').value = auf('Muster AG');
  q('#fa').value = 'v';
  tippe('#fs', '101');
  tippe('#fk', '50');
  ab('#kf');
  pruef('Zu großer Verkauf abgelehnt', d.open && /mehr Stücke verkauft/.test(q('#ff').textContent));
  d.close();

  // Kauf ändern und löschen
  kauf(K[0]);
  pruef('Ändern füllt das Formular', q('#fs').value === '100' && q('#fk').value === '30');
  tippe('#fs', '80');
  ab('#kf');
  pruef('Änderung übernommen', K.length === 1 && K[0].s === 80 && K[0].rid === 'rec1');
  kauf(K[0]);
  q('[data-a=del]').click();
  pruef('Löschen', !d.open && K.length === 0);

  // Umschichten: Betrag und Stück rechnen sich aus, das Depot bleibt
  K = [{ id: 'a', w: auf('Muster AG'), s: 100, k: 30, g: 0, d: '2025-01-01', art: 'k', rid: 'rec1' }];
  const echt = JSON.stringify(K);
  S.tab = 'plan';
  zeig();
  q('[data-a=pgeld]').click();
  tippe('#pb', '10.000');
  ab('#pf');
  pruef('Neues Geld', !d.open && PLAN.geld === 10000);
  q('[data-a=pneu][data-v=v]').click();
  tippe('#ps', '101');
  ab('#pf');
  pruef('Plan: zu großer Verkauf abgelehnt', d.open && /nur 100 Stück/.test(q('#pm').textContent));
  q('[data-a=pviel]').click();
  pruef('Alle Stücke', q('#ps').value === '100' && q('#pb').value === '5000');
  ab('#pf');
  q('[data-a=pneu][data-v=k]').click();
  q('#pw').value = auf('Sample Inc');
  tippe('#pb', '1.050');
  pruef('Betrag zu ganzen Stücken', q('#ps').value === '10');
  ab('#pf');
  pruef('Plan hat zwei Schritte', PLAN.l.length === 2 && /Noch übrig/.test(q('#m').textContent));
  // Käufe in Prozent: 15.000 Euro minus Steuern, erst einzeln, dann alle zusammen
  const zwei = () => PLAN.l.filter((x) => x.art === 'k'),
    stueck = () => planRechnung().gut.filter((x) => x.art === 'k');
  q('[data-a=pneu][data-v=k]').click();
  q('#pw').value = auf('Probe plc');
  tippe('#pp', '20');
  // von 15.000 Euro gehen Steuern auf den Verkauf ab, deshalb etwas unter 3.000
  const teil = num(q('#pb').value);
  pruef(
    'Prozent füllt Stück und Betrag',
    (teil > 2800 && teil <= 3000 && +q('#ps').value > 0) || [q('#ps').value, teil],
  );
  ab('#pf');
  pruef('Prozent gemerkt', !d.open && zwei()[1].p === 20 && /20.% vom Geld/.test(q('#m').textContent));
  q('[data-a=pedit][data-v=' + zwei()[1].id + ']').click();
  pruef('Prozent steht wieder da', q('#pp').value === '20');
  tippe('#ps', '7');
  pruef('Stück macht wieder fest', q('#pp').value === '');
  d.close();
  q('[data-a=pteil]').click();
  const [eins, noch] = d.querySelectorAll('[data-p]');
  const setz = (e, v) => ((e.value = v), e.dispatchEvent(new Event('input', { bubbles: true })));
  setz(eins, '90');
  ab('#pf');
  pruef('Über 100 % abgelehnt', d.open && /110.%/.test(q('#pm').textContent) && !zwei()[0].p);
  setz(eins, '20');
  setz(noch, '40');
  pruef('Ausgleichen angeboten', !q('#pbal').hidden);
  q('#pbal').click();
  pruef('Prozente ausgeglichen', eins.value === '33,33' && noch.value === '66,67' && q('#pbal').hidden && d.open);
  setz(noch, '20');
  setz(eins, '80');
  pruef('Verteilung sichtbar', /100.%/.test(q('#pe').textContent) && /Stück/.test(q('#d [data-r]').textContent));
  ab('#pf');
  pruef(
    '20 und 80 %',
    !d.open &&
      zwei()
        .map((x) => x.p)
        .join() === '80,20' &&
      planRechnung().rest < 5,
  );
  q('[data-a=pteil]').click();
  const fest = stueck()[0].s;
  setz(d.querySelector('[data-p]'), '');
  ab('#pf');
  // Regler: Beträge ändern sich, ohne dass die Seite neu gezeichnet wird
  // erst den nachgebauten Abgleich zu Ende laufen lassen, er leert den Bestand
  await ruhe();
  K = JSON.parse(echt);
  zeig();
  const regler = [...document.querySelectorAll('[data-pm]')],
    zusammen = planRechnung().kaeufe,
    betraege = () => regler.reduce((a, r) => a + +r.nextElementSibling.textContent.replace(/\D/g, ''), 0),
    passt = () => Math.abs(betraege() - zusammen) <= regler.length;
  pruef('Regler gleich verteilt', regler.length > 0 && passt());
  regler[0].value = '70';
  regler[0].dispatchEvent(new Event('input', { bubbles: true }));
  regler[0].dispatchEvent(new Event('change', { bubbles: true }));
  const anteil = regler.length > 1 ? 70 : 100;
  pruef('Regler geschoben', regler[0].isConnected && PLAN.mon[regler[0].dataset.pm] === anteil && passt());
  pruef(
    'Regler gespeichert',
    JSON.parse(localStorage.getItem('dividenden-v1')).PLAN.mon[regler[0].dataset.pm] === anteil,
  );
  await ruhe();
  pruef('Wirkung bleibt stehen', /Mehr Dividende/.test(q('#pkz').textContent) && /Ex-Tage/.test(q('#m').textContent));
  q('[data-a=pmon][data-v=gleich]').click();
  pruef('Wieder gleich verteilt', !Object.keys(PLAN.mon).length);
  // Szenarien: speichern, ändern, überschreiben, zweites anlegen, öffnen mit Warnung, löschen
  const imSpeicher = () => JSON.parse(localStorage.getItem('dividenden-v1')).SZ;
  q('[data-a=szneu]').click();
  tippe('#szn', ' ');
  ab('#szf');
  pruef('Szenario ohne Namen abgelehnt', d.open && /Namen/.test(q('#szm').textContent) && !SZ.length);
  tippe('#szn', 'Viel Geld');
  ab('#szf');
  pruef('Szenario gespeichert', !d.open && imSpeicher().length === 1 && /„Viel Geld“/.test(q('.szl').textContent));
  const altesGeld = PLAN.geld;
  PLAN = { ...PLAN, geld: 777 };
  zeig();
  pruef('Szenario geändert', /geändert/.test(q('.szl').textContent));
  q('[data-a=szneu]').click();
  pruef('Gleicher Name überschreibt', /überschreiben/.test(q('#szk').textContent));
  tippe('#szn', 'Wenig Geld');
  pruef('Neuer Name legt an', /neues/.test(q('#szk').textContent));
  ab('#szf');
  pruef('Zwei Szenarien', SZ.length === 2 && SZ[0].plan.geld === altesGeld && SZ[1].plan.geld === 777);
  q('[data-a=szliste]').click();
  q('#d [data-a=szauf]').click();
  pruef('Gespeichertes öffnet ohne Rückfrage', !d.open && PLAN.geld === altesGeld);
  PLAN = { ...PLAN, geld: 5 };
  zeig();
  q('[data-a=szliste]').click();
  d.querySelectorAll('[data-a=szauf]')[1].click();
  pruef('Rückfrage vor dem Verwerfen', d.open && PLAN.geld === 5 && /nicht gespeichert/.test(d.textContent));
  q('[data-a=szja]').click();
  pruef('Geöffnet', !d.open && PLAN.geld === 777);
  q('[data-a=szliste]').click();
  q('#d [data-a=bn][data-v="1"]').click();
  pruef('Netto in der Liste', S.netto && d.open && q('#szs [aria-pressed=true]').textContent === 'Netto');
  S.netto = false;
  q('[data-a=szweg]').click();
  pruef('Löschen fragt nach', SZ.length === 2 && /löschen\?/.test(d.textContent));
  q('[data-a=szloesch]').click();
  pruef('Eins gelöscht', d.open && SZ.length === 1 && imSpeicher().length === 1);
  q('[data-a=szweg]').click();
  q('[data-a=szloesch]').click();
  pruef('Alle gelöscht', !d.open && !SZ.length && PLAN.geld === 777);
  // Methode erklären: Schalter im Fenster, Regler für den Zins, Fenster bleibt dasselbe
  detail('mth|geld');
  q('#d [data-a=bn][data-v="1"]').click();
  pruef(
    'Netto in der Erklärung',
    S.netto && d.open && /Geldgewichtet/.test(q('#dt').textContent) && /Abgeltungsteuer/.test(d.textContent),
  );
  q('#d [data-a=bn][data-v=""]').click();
  pruef('Brutto in der Erklärung', !S.netto && d.open && !/Abgeltungsteuer/.test(d.textContent) && WEG.length === 1);
  const zins = q('#mz');
  zins.value = 149;
  zins.dispatchEvent(new Event('input', { bubbles: true }));
  pruef('Zins geht auf', /Passt/.test(q('#mza').textContent) && /14,9/.test(q('#mzw').textContent));
  q('#d [data-a=zu]').click();
  // das geschlossene Fenster darf beim Umschalten auf der Seite nicht wieder aufgehen
  q('#m [data-a=bn][data-v="1"]').click();
  pruef('Netto auf der Seite öffnet kein Fenster', S.netto && !d.open);
  q('#m [data-a=bn][data-v=""]').click();
  pruef('Leeres Feld: Stückzahl bleibt', !zwei()[0].p && zwei()[0].s === fest && noch.value === '20');
  pruef('Depot unverändert', JSON.stringify(K) === echt);

  // Ansicht umstellen: Klick in den Einstellungen, die Abschnitte stehen danach in Spalten oder untereinander
  const wurzel = document.documentElement,
    waehle = (v) => (einst(), q(`#d [data-a=ansicht][data-v=${v}]`).click());
  S.tab = 'start';
  waehle('tablet');
  pruef('Ansicht Tablet', wurzel.classList.contains('breit') && q('#m .spalten').children.length === 2);
  pruef('Ansicht gemerkt', JSON.parse(localStorage.getItem('dividenden-v1')).E.ansicht === 'tablet');
  pruef('Hinweis zur Ansicht', d.open && /„Tablet“/.test(q('#eans').textContent));
  waehle('mobil');
  pruef('Ansicht Mobil', !wurzel.classList.contains('breit') && !q('#m .spalten'));
  waehle('auto');
  d.close();

  // Vollbild: Attrappe, weil der Browser es ohne echtes Tippen ablehnt
  let voll = null,
    erlaubt = true;
  Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
  Object.defineProperty(document, 'fullscreenElement', { get: () => voll, configurable: true });
  wurzel.requestFullscreen = async () => {
    if (!erlaubt) throw new TypeError('abgelehnt');
    voll = wurzel;
  };
  document.exitFullscreen = async () => (voll = null);
  const vollKnopf = (v) => q(`#d [data-a=voll][data-v="${v}"]`),
    E_voll = (v) => window.eval(`E.voll = ${v}`),
    vollGemerkt = () => JSON.parse(localStorage.getItem('dividenden-v1')).E.voll;
  q('h1, header').click();
  pruef('Vollbild ist zuerst aus', !voll);
  einst();
  erlaubt = false;
  vollKnopf(1).click();
  await ruhe();
  pruef(
    'Vollbild abgelehnt',
    vollKnopf('').ariaPressed === 'true' && vollGemerkt() === false && /nicht geklappt/.test(q('#evo').textContent),
  );
  erlaubt = true;
  vollKnopf(1).click();
  await ruhe();
  pruef('Vollbild an', voll === wurzel && d.open && vollKnopf(1).ariaPressed === 'true' && vollGemerkt() === true);
  d.close();
  // von Hand verlassen oder App neu geöffnet: Das nächste Tippen holt es zurück
  voll = null;
  q('header').click();
  await ruhe();
  pruef('Vollbild nach dem Tippen wieder da', voll === wurzel);
  einst();
  voll = null;
  vollKnopf('').click();
  await ruhe();
  pruef('Vollbild aus', !voll && vollGemerkt() === false);
  d.close();
  q('header').click();
  await ruhe();
  pruef('Vollbild bleibt aus', !voll);
  // zweimal tippen: auf freien Stellen hin und zurück, auf Knöpfen, mit der Maus und zu weit auseinander nicht
  const zweimal = async (s, art = 'touch', weg = 0) => {
    for (const x of [100, 100 + weg])
      q(s).dispatchEvent(new PointerEvent('click', { bubbles: true, pointerType: art, clientX: x, clientY: 30 }));
    await ruhe();
    return !!voll;
  };
  pruef('Doppeltippen mit der Maus zählt nicht', !(await zweimal('header', 'mouse')));
  pruef('Zwei Stellen zählen nicht', !(await zweimal('header', 'touch', 90)));
  pruef('Doppeltippen auf Knopf zählt nicht', !(await zweimal('#n button')));
  pruef('Doppeltippen schaltet ein', (await zweimal('header')) && vollGemerkt() === true);
  pruef('Doppeltippen schaltet aus', !(await zweimal('header')) && vollGemerkt() === false);
  // gewählt, aber gerade nicht aktiv: Das erste Tippen holt es zurück, das zweite darf es nicht wieder beenden
  E_voll(true);
  pruef('Doppeltippen nach dem Öffnen bleibt im Vollbild', await zweimal('header'));
  pruef('Danach wieder normal', !(await zweimal('header')) && vollGemerkt() === false);

  // Detailfenster öffnen und schließen
  S.tab = 'start';
  zeig();
  detail('trk|' + auf('Muster AG'));
  pruef('Detailfenster', d.open && /Gesamtrendite/.test(d.textContent));
  q('#d [data-a=zu]').click();
  pruef('Detailfenster zu', !d.open);

  // Gerätesperre: einschalten, sperren, Abbruch, entsperren, ausschalten
  const sichtbar = (s) => q(s).getClientRects().length > 0,
    gespeichert = () => localStorage.getItem('dividenden-sperre');
  einst();
  await ruhe();
  pruef('Sperre ist zuerst aus', !q('#esp').checked && !q('#esp').disabled && gespeichert() === null);
  window.JA = false;
  q('#esp').click();
  await ruhe();
  pruef('Einschalten abgebrochen', !q('#esp').checked && gespeichert() === null);
  window.JA = true;
  q('#esp').click();
  await ruhe();
  pruef('Sperre eingeschaltet', q('#esp').checked && !!gespeichert());
  K = [{ id: 'a', w: auf('Muster AG'), s: 100, k: 30, g: 0, d: '2025-01-01', art: 'k', rid: 'rec1' }];
  window.JA = false;
  sperren();
  zeig();
  await ruhe();
  pruef(
    'Gesperrt ist nichts zu sehen',
    !d.open && !d.innerHTML && !q('#m').innerHTML && !q('#n').innerHTML && !['header', '#m', '#n'].some(sichtbar),
  );
  pruef('Sperrbildschirm', sichtbar('#zua') && sichtbar('#zur') && /Nicht entsperrt/.test(q('#zu').textContent));
  window.JA = true;
  q('#zua').click();
  await ruhe();
  pruef('Entsperrt', !q('#zu') && sichtbar('header') && /Muster/.test(q('#m').textContent));
  einst();
  await ruhe();
  window.JA = false;
  q('#esp').click();
  await ruhe();
  pruef('Ausschalten abgebrochen', q('#esp').checked && !!gespeichert());
  window.JA = true;
  q('#esp').click();
  await ruhe();
  pruef('Sperre ausgeschaltet', !q('#esp').checked && gespeichert() === null);
  d.close();
  return E;
}
const seite = () => {
  const skript = (t) => `<script>${t.replaceAll('</script', '<\\/script')}</script>`;
  return readFileSync(join(WURZEL, 'index.html'), 'utf8')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
    .replace('<head>', '<head>' + skript(`(${vorher})(${JSON.stringify(DATEN)})`))
    .replace(
      '</body>',
      skript(
        `addEventListener('load', async () => { let r; try { r = await (${pruefungen})(); } catch (e) { r = { Absturz: String(e.stack) }; } const p = document.createElement('pre'); p.id = 'ergebnis'; p.textContent = 'ANFANG' + JSON.stringify(r) + 'ENDE'; document.body.append(p); });`,
      ) + '</body>',
    );
};

test('Fenster der App im echten Browser', { skip: !CHROME && !process.env.CI && 'kein Chrome gefunden' }, async () => {
  assert.ok(CHROME, 'Chrome fehlt');
  const server = createServer((a, r) => {
      const pfad = new URL(a.url, 'http://x').pathname,
        datei = join(WURZEL, pfad);
      if (pfad === '/') return r.writeHead(200, { 'Content-Type': 'text/html' }).end(seite());
      if (pfad === '/sw.js' || pfad.includes('..') || !existsSync(datei)) return r.writeHead(404).end();
      r.writeHead(200, { 'Content-Type': ART[extname(datei)] || 'application/octet-stream' }).end(readFileSync(datei));
    }),
    profil = mkdtempSync(join(tmpdir(), 'dividenden-'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const html = await new Promise((gut, schlecht) =>
      execFile(
        CHROME,
        [
          '--headless=new',
          '--no-sandbox',
          '--disable-gpu',
          '--no-proxy-server',
          `--user-data-dir=${profil}`,
          '--virtual-time-budget=20000',
          '--dump-dom',
          `http://127.0.0.1:${server.address().port}/`,
        ],
        { timeout: 60000, maxBuffer: 2e7 },
        (e, aus) => (e && !aus ? schlecht(e) : gut(aus)),
      ),
    );
    const roh = html.match(/ANFANG(\{.*?\})ENDE<\/pre>/s)?.[1];
    assert.ok(roh, 'Die Prüfungen sind nicht durchgelaufen');
    const E = JSON.parse(roh.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'));
    assert.deepEqual(
      Object.entries(E).filter(([, x]) => x !== true),
      [],
    );
    assert.ok(Object.keys(E).length > 18);
  } finally {
    server.close();
    rmSync(profil, { recursive: true, force: true, maxRetries: 5 });
  }
});
