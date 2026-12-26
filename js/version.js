'use strict';
// App-Version prüfen und aktualisieren.

// ---- App-Version ----
let NEU = '';
async function neuste() {
  const a = await fetch('version.json?' + Date.now(), { cache: 'no-store' });
  if (!a.ok) throw Error();
  return a.json();
}
const juenger = (a, b) => {
  const x = String(a).split('.').map(Number),
    y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
const warteAuf = (ziel, art, ms) =>
  new Promise((ok, nein) => {
    const t = setTimeout(() => nein(Error('Zeit abgelaufen')), ms);
    ziel.addEventListener(
      art,
      () => {
        clearTimeout(t);
        ok();
      },
      { once: true },
    );
  });
// Holt die neue Version vollständig in den Speicher, schaltet um und startet neu.
async function umschalten() {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) {
    await fetch('index.html', { cache: 'reload' });
    return;
  }
  await reg.update();
  for (let i = 0; !reg.waiting && reg.installing && i < 60; i++) await new Promise((r) => setTimeout(r, 250));
  if (!reg.waiting) return;
  const da = warteAuf(navigator.serviceWorker, 'controllerchange', 10000);
  reg.waiting.postMessage('uebernehmen');
  await da;
}
async function appNeu() {
  const e = $('#erg2'),
    sag = (h) => {
      if (e) e.innerHTML = h;
    },
    sperr = (an) => document.querySelectorAll('[data-a=app]').forEach((b) => (b.disabled = an));
  sperr(true);
  sag('<p><span></span><span>Neue Version wird gesucht.</span></p>');
  try {
    const d = await neuste();
    if (!juenger(d.version, VERSION)) {
      NEU = '';
      sag(zeileP(true, `Du hast die neueste Version ${VERSION}.`));
    } else {
      sag(`<p><span></span><span>Version ${esc(d.version)} wird geladen.</span></p>`);
      await umschalten();
      merke();
      location.reload();
      return;
    }
  } catch (x) {
    sag(zeileP(false, 'Das hat nicht geklappt. Bitte prüfe die Internetverbindung und versuche es noch einmal.'));
  }
  sperr(false);
}
let VZEIT = 0;
const schauNeu = async () => {
  if (Date.now() - VZEIT < 36e5) return;
  VZEIT = Date.now();
  try {
    const d = await neuste();
    if (juenger(d.version, VERSION)) {
      NEU = String(d.version);
      if (bereit) zeig();
    } else if (d.version === VERSION)
      (await navigator.serviceWorker?.getRegistration())?.waiting?.postMessage('uebernehmen');
  } catch (e) {}
};
