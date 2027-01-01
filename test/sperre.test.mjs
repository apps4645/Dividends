// Gerätesperre mit nachgebautem Browser: Speicher, Fenster, Uhr und Entsperrung des Geräts sind Attrappen.
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { lies } from './laden.mjs';

const KENNUNG = Buffer.from([1, 2, 3, 4]).toString('base64');
// uv: Hat das Gerät den Nutzer geprüft? Die Angaben stehen im 33. Byte.
const antwort = (uv, id = [1, 2, 3, 4]) => {
  const daten = new Uint8Array(37);
  daten[32] = uv ? 5 : 1;
  return {
    rawId: Uint8Array.from(id).buffer,
    response: { authenticatorData: daten.buffer, getAuthenticatorData: () => daten.buffer },
  };
};
const ruhe = () => new Promise((r) => setTimeout(r, 5));

function geraet({ an = false, offen = 0, geht = true } = {}) {
  const speicher = new Map([['fremde-app', 'bleibt']]);
  speicher.set('dividenden-v1', JSON.stringify({ TOKEN: 'patErfunden', OFFEN: Array(offen).fill({}), E: {} }));
  if (an) speicher.set('dividenden-sperre', KENNUNG);
  const g = { speicher, uhr: 1e12, verdeckt: false, anfragen: [], hoerer: {}, wecker: [], geladen: 0, gezeichnet: 0 };
  const teile = {},
    klassen = new Set();
  const teil = (id) => ({
    id,
    innerHTML: '',
    textContent: '',
    open: false,
    setAttribute() {},
    focus() {},
    close() {
      this.open = false;
    },
    remove() {
      for (const k of Object.keys(teile)) if (k.startsWith('#zu')) delete teile[k];
    },
    replaceChildren(t) {
      this.textContent = t;
    },
  });
  for (const s of ['#d', '#m', '#n', '#esm']) teile[s] = teil(s);
  // Die Antwort des Geräts: eine Funktion, die einen Schlüssel liefert oder einen Fehler wirft
  g.antwort = () => antwort(true);
  const frage = (art) => async (o) => {
    g.anfragen.push([art, o.publicKey]);
    return g.antwort(o);
  };
  const c = vm.createContext({
    console,
    btoa,
    atob,
    crypto,
    AbortController,
    Date: { now: () => g.uhr },
    setTimeout: (f, ms) => g.wecker.push([f, ms]),
    localStorage: {
      getItem: (k) => speicher.get(k) ?? null,
      setItem: (k, v) => speicher.set(k, v),
      removeItem: (k) => speicher.delete(k),
    },
    location: { reload: () => g.geladen++ },
    navigator: { credentials: { create: frage('create'), get: frage('get') } },
    PublicKeyCredential: { isUserVerifyingPlatformAuthenticatorAvailable: async () => geht },
    addEventListener: (n, f) => (g.hoerer[n] = f),
    document: {
      get hidden() {
        return g.verdeckt;
      },
      documentElement: {
        classList: {
          add: (k) => klassen.add(k),
          remove: (k) => klassen.delete(k),
          toggle: (k, x) => (x ? klassen.add(k) : klassen.delete(k)),
        },
      },
      createElement: () => teil('neu'),
      body: { append: (e) => (teile['#zu'] = e) },
      querySelector: (s) => {
        // was auf dem Sperrbildschirm steht, gibt es, sobald es im Text vorkommt
        const m = s.match(/^#(zu\w+)$/);
        if (m) return teile['#zu']?.innerHTML.includes(`id="${m[1]}"`) ? (teile[s] ??= teil(s)) : null;
        return teile[s] ?? null;
      },
      addEventListener: (n, f) => (g.hoerer[n] = f),
    },
  });
  vm.runInContext(lies('js/sperre.js'), c);
  vm.runInContext(
    `const $ = (s) => document.querySelector(s), LS = 'dividenden-v1', LSD = 'dividenden-daten', heute = 'H'; let bereit = false, OFFEN = [], TAG_ = 'H';
     const datumHeute = () => TAG_, lies = () => JSON.parse(localStorage.getItem(LS)) || {};
     const verbinden = () => { bereit = true; OFFEN = lies().OFFEN || []; zeig(); };
     function zeig() { if (ZU) return; $('#m').innerHTML = 'Beträge'; $('#n').innerHTML = 'Menü'; }`,
    c,
  );
  const x = (code) => vm.runInContext(code, c);
  return Object.assign(g, {
    x,
    klassen,
    teile,
    bild: () => teile['#zu']?.innerHTML || '',
    start: async () => (x('sperreStarten()'), await ruhe()),
    tippe: async (id) => (x(`$('${id}').onclick()`), await ruhe()),
    // im Hintergrund, für so viele Minuten. mitWecker: Das Gerät lässt die App dort weiterlaufen.
    weg: async (minuten, mitWecker) => {
      g.verdeckt = true;
      g.hoerer.visibilitychange();
      g.uhr += minuten * 60e3;
      if (mitWecker) for (const [f, ms] of g.wecker.splice(0)) if (ms <= minuten * 60e3) f();
      g.imHintergrund = teile['#m'].innerHTML;
      g.verdeckt = false;
      g.hoerer.visibilitychange();
      await ruhe();
    },
    schalter: async (soll) => {
      const c = { checked: soll, disabled: false };
      g.c = c;
      x('sperreStellen')(c);
      await ruhe();
      return c;
    },
  });
}
const NEIN = () => {
  throw Object.assign(Error('abgebrochen'), { name: 'NotAllowedError' });
};

test('Sperre aus: Die App startet wie immer und fragt nichts ab', async () => {
  const g = geraet();
  await g.start();
  assert.equal(g.teile['#m'].innerHTML, 'Beträge');
  assert.equal(g.bild(), '');
  assert.equal(g.klassen.size, 0);
  await g.weg(60, true);
  assert.equal(g.teile['#m'].innerHTML, 'Beträge');
  assert.equal(g.anfragen.length, 0);
});

test('Sperre an: Vor dem Entsperren wird nichts gelesen und gezeichnet, danach schon', async () => {
  const g = geraet({ an: true });
  // schon beim Laden der Datei, also vor dem ersten Bild
  assert.ok(g.klassen.has('gesperrt'));
  let gut;
  g.antwort = () => new Promise((r) => (gut = r));
  await g.start();
  assert.match(g.bild(), /Dividenden.*Entsperren.*App zurücksetzen/s);
  assert.equal(g.teile['#m'].innerHTML, '');
  assert.equal(g.x('bereit'), false);
  // die Abfrage läuft von selbst und nur für den Schlüssel dieses Geräts
  const [art, o] = g.anfragen[0];
  assert.equal(art, 'get');
  assert.equal(o.userVerification, 'required');
  assert.deepEqual(
    Array.from(o.allowCredentials, (k) => Buffer.from(k.id).toString('base64')),
    [KENNUNG],
  );
  gut(antwort(true));
  await ruhe();
  assert.equal(g.teile['#m'].innerHTML, 'Beträge');
  assert.equal(g.bild(), '');
  assert.ok(!g.klassen.has('gesperrt'));
});

test('Abbruch, Fehler und eine Antwort ohne Prüfung des Nutzers lassen gesperrt', async () => {
  for (const a of [
    NEIN,
    () => {
      throw TypeError('kaputt');
    },
    () => null,
    () => antwort(false),
    () => antwort(true, [9, 9, 9, 9]),
  ]) {
    const g = geraet({ an: true });
    g.antwort = a;
    await g.start();
    assert.equal(g.teile['#m'].innerHTML, '');
    assert.match(g.x("$('#zum').textContent"), /Nicht entsperrt/);
    // von selbst fragt die App nur einmal, auch wenn das Gerät für die Abfrage kurz die App verdeckt
    await g.weg(0.1);
    assert.equal(g.anfragen.length, 1);
    g.antwort = () => antwort(true);
    await g.tippe('#zua');
    assert.equal(g.teile['#m'].innerHTML, 'Beträge');
  }
  // ein beschädigter Eintrag öffnet nicht
  const g = geraet({ an: true });
  g.speicher.set('dividenden-sperre', '%');
  await g.start();
  assert.equal(g.teile['#m'].innerHTML, '');
});

test('Einschalten braucht eine Bestätigung, sonst bleibt die Sperre aus', async () => {
  const g = geraet();
  await g.start();
  for (const a of [NEIN, () => antwort(false), () => null]) {
    g.antwort = a;
    assert.equal((await g.schalter(true)).checked, false);
    assert.equal(g.speicher.has('dividenden-sperre'), false);
    assert.match(g.teile['#esm'].textContent, /bleibt aus/);
  }
  g.antwort = () => antwort(true);
  assert.equal((await g.schalter(true)).checked, true);
  assert.equal(g.speicher.get('dividenden-sperre'), KENNUNG);
  const o = g.anfragen.at(-1)[1];
  assert.deepEqual(
    { ...o.authenticatorSelection },
    { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
  );
  assert.equal(o.attestation, 'none');
  // ältere Browser: ohne Angabe beim Anlegen folgt gleich eine Abfrage
  const h = geraet();
  await h.start();
  h.antwort = () => {
    const a = antwort(true);
    delete a.response.getAuthenticatorData;
    return a;
  };
  assert.equal((await h.schalter(true)).checked, true);
  assert.deepEqual(
    h.anfragen.map((q) => q[0]),
    ['create', 'get'],
  );
});

test('Ausschalten geht nur nach Bestätigung', async () => {
  const g = geraet({ an: true });
  await g.start();
  g.antwort = NEIN;
  assert.equal((await g.schalter(false)).checked, true);
  assert.equal(g.speicher.get('dividenden-sperre'), KENNUNG);
  assert.match(g.teile['#esm'].textContent, /bleibt an/);
  g.antwort = () => antwort(true);
  assert.equal((await g.schalter(false)).checked, false);
  assert.equal(g.speicher.has('dividenden-sperre'), false);
});

test('Ohne Bildschirmsperre oder WebAuthn ist der Schalter nicht wählbar und nennt den Grund', async () => {
  const lage = async (g) => {
    g.teile['#esp'] = { checked: g.speicher.has('dividenden-sperre'), disabled: true };
    await g.x('sperrSchalter()');
    return g.teile['#esp'].disabled;
  };
  const gut = geraet();
  assert.equal(await lage(gut), false);
  assert.equal(gut.teile['#esm'].textContent, '');
  const ohne = geraet({ geht: false });
  assert.equal(await lage(ohne), true);
  assert.match(ohne.teile['#esm'].textContent, /keine Bildschirmsperre/);
  const alt = geraet();
  alt.x('delete navigator.credentials');
  assert.equal(await lage(alt), true);
  assert.match(alt.teile['#esm'].textContent, /Browser/);
  assert.equal(await lage(geraet({ an: true, geht: false })), false);
});

test('Nach mehr als 5 Minuten im Hintergrund ist wieder gesperrt, vorher nicht', async () => {
  for (const mitWecker of [false, true]) {
    const g = geraet({ an: true });
    await g.start();
    await g.weg(4.9, mitWecker);
    await g.weg(5, mitWecker);
    assert.equal(g.teile['#m'].innerHTML, 'Beträge');
    assert.equal(g.anfragen.length, 1);
    g.teile['#d'].open = true;
    g.teile['#d'].innerHTML = 'Einstellungen';
    g.antwort = NEIN;
    await g.weg(5.1, mitWecker);
    // läuft die App im Hintergrund weiter, ist sie dort schon leer
    assert.equal(g.imHintergrund, mitWecker ? '' : 'Beträge');
    assert.deepEqual([g.teile['#m'].innerHTML, g.teile['#n'].innerHTML, g.teile['#d'].innerHTML], ['', '', '']);
    assert.equal(g.teile['#d'].open, false);
    assert.equal(g.anfragen.length, 2);
    // ein Abgleich, der jetzt fertig wird, zeigt nichts an
    g.x('zeig()');
    assert.equal(g.teile['#m'].innerHTML, '');
    g.antwort = () => antwort(true);
    await g.tippe('#zua');
    assert.equal(g.teile['#m'].innerHTML, 'Beträge');
  }
  // zurückgestellte Uhr
  const g = geraet({ an: true });
  await g.start();
  g.antwort = NEIN;
  await g.weg(-60);
  assert.equal(g.teile['#m'].innerHTML, '');
});

test('Eine Bestätigung zum Ausschalten zählt nicht mehr, wenn inzwischen gesperrt wurde', async () => {
  const g = geraet({ an: true });
  await g.start();
  const warten = [];
  g.antwort = () => new Promise((r) => warten.push(r));
  await g.schalter(false);
  g.x('sperren()');
  await ruhe();
  warten[0](antwort(true));
  await ruhe();
  assert.equal(g.speicher.get('dividenden-sperre'), KENNUNG);
  assert.equal(g.teile['#m'].innerHTML, '');
});

test('Zurücksetzen fragt nach, warnt vor ungespeicherten Änderungen und löscht nur auf dem Gerät', async () => {
  const g = geraet({ an: true, offen: 2 });
  g.antwort = NEIN;
  await g.start();
  await g.tippe('#zur');
  assert.match(g.bild(), /2 Änderungen sind noch nicht in Airtable gespeichert/);
  assert.match(g.bild(), /In Airtable wird nichts gelöscht/);
  await g.tippe('#zub');
  assert.match(g.bild(), /Entsperren/);
  assert.equal(g.speicher.size, 3);
  await g.tippe('#zur');
  await g.tippe('#zul');
  assert.deepEqual([...g.speicher.keys()], ['fremde-app']);
  assert.equal(g.geladen, 1);
  assert.equal(g.x('GELEERT'), true);
  const ohne = geraet({ an: true });
  ohne.antwort = NEIN;
  await ohne.start();
  await ohne.tippe('#zur');
  assert.doesNotMatch(ohne.bild(), /noch nicht in Airtable/);
});

test('Nach dem Zurücksetzen speichert ein laufender Abgleich nichts mehr', () => {
  assert.match(lies('js/airtable.js'), /const merke = \(\) => \{\s*if \(GELEERT\) return;/);
  assert.match(lies('js/ansichten.js'), /function zeig\(\) \{[^}]*if \(ZU\) return;/);
  assert.doesNotMatch(lies('js/start.js'), /^verbinden\(\);/m);
});
