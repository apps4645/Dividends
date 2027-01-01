'use strict';
// Ansicht für Handy, Tablet und Desktop. Auf breiten Bildschirmen stehen die Abschnitte in Spalten.
// Das Menü steht auf dem Handy unten, auf dem Tablet oben und auf dem Desktop an der Seite.

const GERAETE = { mobil: 'Mobil', tablet: 'Tablet', desktop: 'Desktop' };
// Ab diesen Breiten passen zwei Spalten und, quer gehalten, das Menü in eine Zeile oder an die Seite. Darunter bleibt es bei der Handy-Ansicht.
const AB_BREIT = 760,
  AB_QUER = 1120,
  LUECKE = 32;
// art: Ansicht, breit: mehrere Spalten, quer: Platz wie auf einem quer gehaltenen Tablet, seite: Breite der Leiste links,
// spalten: Breite jeder Spalte, innen: ganze Breite, leisten: Zeitleisten im Kalender, hoch: Höhe ohne das Menü
const HANDY = {
  art: 'mobil',
  breit: false,
  quer: false,
  seite: 0,
  spalten: [350],
  innen: 350,
  leisten: 1,
  hoch: 800,
};
let LAGE = HANDY;
// Welche Ansicht gilt: die gewählte, sonst nach Größe und Bedienung. klein ist die kürzere Seite des Geräts.
const geraet = (gewaehlt, breite, klein, finger) =>
  breite < AB_BREIT ? 'mobil' : GERAETE[gewaehlt] ? gewaehlt : klein < 600 ? 'mobil' : finger ? 'tablet' : 'desktop';
// Übersicht, die Dividenden aller Jahre und manche Dashboards haben links ein großes Bild und rechts eine schmale Spalte
const grossesBild = () =>
  S.tab === 'start' ||
  (S.tab === 'analyse' && S.ana !== 'w' && gesamt()) ||
  (S.tab === 'dash' && ['geld', 'matrix', 'karte', 'stand'].includes(S.dash));
function masse(gewaehlt, breite, klein, finger, hoch) {
  const art = geraet(gewaehlt, breite, klein, finger);
  if (art === 'mobil') return HANDY;
  const tablet = art === 'tablet',
    quer = breite >= AB_QUER,
    seite = quer && !tablet ? 236 : 0,
    innen = Math.min(1560, breite - seite - 2 * LUECKE),
    // die übrigen Dashboards haben nur zwei Abschnitte, der Ernstfall rechts eine Liste in zwei Spalten
    drei = innen >= (tablet ? 1180 : 1240) && S.tab !== 'dash',
    teile = grossesBild()
      ? [quer ? 1.6 : 1.35, 1]
      : S.tab === 'dash' && S.dash === 'ernst' && tablet && breite >= 1300
        ? [1, 1.7]
        : drei
          ? [1, 1, 1]
          : [1, 1],
    platz = (innen - LUECKE * (teile.length - 1)) / teile.reduce((a, t) => a + t);
  return {
    art,
    breit: true,
    quer,
    seite,
    spalten: teile.map((t) => Math.floor(t * platz)),
    innen,
    leisten: !quer ? 2 : tablet && innen >= 1180 ? 4 : 3,
    hoch: hoch - (seite ? 0 : quer ? 76 : 140),
  };
}
// Misst das Fenster und stellt die Gestaltung darauf ein. Die Höhe wird nur mit einer neuen Breite gemessen, sonst würde die Bildschirmtastatur stören.
let HOEHE = 0;
function einmessen() {
  const w = document.documentElement,
    breite = w.clientWidth;
  LAGE = masse(
    E.ansicht,
    breite,
    Math.min(screen.width, screen.height),
    matchMedia('(pointer: coarse)').matches,
    (HOEHE = LAGE.fenster === breite ? HOEHE : w.clientHeight),
  );
  LAGE = { ...LAGE, fenster: breite };
  w.classList.toggle('breit', LAGE.breit);
  w.classList.toggle('quer', LAGE.quer);
  w.classList.toggle('seite', LAGE.seite > 0);
  w.classList.toggle('oben', LAGE.art === 'tablet');
  // auf einem großen Bildschirm ausdrücklich „Mobil“ gewählt
  w.classList.toggle('schmal', !LAGE.breit && E.ansicht === 'mobil' && breite >= AB_BREIT);
  w.style.setProperty('--seite', LAGE.seite + 'px');
  w.style.setProperty('--innen', LAGE.innen + 'px');
}
// Breite, in der ein Bild gezeichnet wird. Auf dem Handy ist das ein gedachtes Feld von 350 px, das mit dem Bildschirm schrumpft.
const bildBreite = (ganz) => (LAGE.breit ? (ganz ? LAGE.innen : LAGE.spalten[0]) : 350);
// Passen so viele Säulen dieser Breite nebeneinander? Sonst wischt man.
const passt = (n, je, ganz) => LAGE.breit && n * je <= bildBreite(ganz);
// Stellt die Abschnitte in Spalten, jeder kommt in die gerade kürzeste. „ganz“ geht über alle Spalten.
function verteilen() {
  if (!LAGE.breit) return;
  const m = $('#m'),
    y = scrollY;
  let feld = null;
  for (const e of [...m.children]) {
    if (e.classList.contains('ganz')) {
      feld = null;
      continue;
    }
    if (!feld) {
      feld = document.createElement('div');
      feld.className = 'ganz spalten';
      feld.style.gridTemplateColumns = LAGE.spalten.map((b) => `minmax(0,${b}fr)`).join(' ');
      feld.append(...LAGE.spalten.map(() => document.createElement('div')));
      m.insertBefore(feld, e);
    }
    const kurz = [...feld.children].reduce((a, b) => (hoeheVon(b) < hoeheVon(a) ? b : a));
    kurz.append(e);
  }
  // beim Umstellen ist die Seite kurz niedriger, dann rutscht sie nach oben
  scrollTo(0, y);
}
const hoeheVon = (spalte) => (spalte.lastElementChild ? spalte.getBoundingClientRect().height : 0);
// Eine lange Liste bekommt auf breiten Bildschirmen zwei Spalten
const zweier = (h) => (LAGE.breit ? `<div class="zweier">${h}</div>` : h);
// Zeichen für das Menü auf breiten Bildschirmen
const ZEICHEN = {
  start:
    '<rect x="3" y="3" width="10" height="11" rx="2"/><rect x="16" y="3" width="5" height="11" rx="2"/><rect x="3" y="17" width="18" height="4" rx="2"/>',
  kalender: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 2v5M16 2v5"/>',
  depot: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  analyse: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M16 3.5A9 9 0 0 1 20.5 8H16z"/>',
  ausblick: '<path d="M3 17l6-6 4 4 8-9"/><path d="M15 6h6v6"/>',
  dash: '<path d="M5 21v-7M12 21V4M19 21V10"/>',
};
const zeichenFuer = (tab) =>
  LAGE.breit
    ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ZEICHEN[tab]}</svg>`
    : '';
const ansichtText = () =>
  `Gerade siehst du die Ansicht „${GERAETE[LAGE.art]}“. „Auto“ erkennt das Gerät selbst. Die Auswahl gilt nur auf diesem Gerät${document.documentElement.clientWidth < AB_BREIT ? ', und auf schmalen Bildschirmen bleibt es bei „Mobil“' : ''}.`;

// ---- Vollbild ----
// Blendet die Leisten des Geräts oben und unten aus. Der Browser erlaubt das nur beim Tippen und merkt es sich nicht,
// deshalb kommt das Vollbild nach jedem Öffnen der App mit der ersten Berührung.
const vollGeht = () => !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen;
// Ein- oder ausschalten. Wahr, wenn es geklappt hat.
async function vollbild(an) {
  try {
    if (an && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (!an && document.fullscreenElement) await document.exitFullscreen();
    return true;
  } catch (e) {
    return false;
  }
}
// Auswahl merken und umschalten. Klappt es nicht, gilt wieder die alte Auswahl.
async function vollWaehlen(an) {
  stelle('voll', an ? '1' : '', an);
  if (await vollbild(an)) return;
  stelle('voll', an ? '' : '1', !an);
  $('#evo')?.replaceChildren('Das hat nicht geklappt. Dein Browser hat das Vollbild abgelehnt.');
}
// Zweimal kurz auf dieselbe freie Stelle getippt schaltet um. Knöpfe, Kacheln und Felder behalten ihre eigene Aufgabe,
// und mit der Maus markiert ein Doppelklick wie gewohnt ein Wort.
const BELEGT = 'a,button,input,select,textarea,label,summary,[data-a]';
let TIPP = null;
function vollDoppelt(e) {
  const vorher = TIPP;
  TIPP = null;
  if (ZU || !vollGeht() || e.pointerType === 'mouse' || e.target === $('#d') || e.target.closest?.(BELEGT))
    return false;
  // „war“ gilt vor dem ersten Tippen, denn das allein kann das gewählte Vollbild schon zurückgeholt haben
  if (vorher && e.timeStamp - vorher.zeit < 400 && Math.hypot(e.clientX - vorher.x, e.clientY - vorher.y) < 40) {
    getSelection()?.removeAllRanges();
    vollWaehlen(!vorher.war);
    return true;
  }
  TIPP = { zeit: e.timeStamp, x: e.clientX, y: e.clientY, war: !!document.fullscreenElement };
  return false;
}
// Nach dem Tippen wieder ins Vollbild, falls gewählt. Ein Link öffnet eine andere Seite, da lohnt es nicht.
function vollNachTippen(ziel) {
  if (!ZU && E.voll && !document.fullscreenElement && !ziel?.closest?.('a[target],[data-a=voll]')) vollbild(true);
}
// Ohne die Leisten ist mehr Platz: Auf breiten Bildschirmen richten sich Bilder nach der Höhe, also neu messen
function vollGewechselt() {
  LAGE = { ...LAGE, fenster: 0 };
  if (bereit && !ZU && LAGE.breit) zeig();
}
const vollTeil = () =>
  `<div style="margin-top:14px"><b>Bildschirm</b>${
    vollGeht()
      ? wahl(
          'voll',
          'Bildschirm',
          E.voll ? 1 : '',
          [
            ['', 'Normal'],
            [1, 'Vollbild'],
          ],
          'margin-top:6px',
        )
      : ''
  }<p class="mu" id="evo" role="status" style="margin-top:8px">${
    vollGeht()
      ? 'Vollbild blendet die Leisten deines Geräts oben und unten aus. Schneller geht es, wenn du zweimal auf eine freie Stelle tippst, genauso kommst du zurück. Nach dem Öffnen der App kommt das Vollbild mit dem ersten Tippen. Die Auswahl gilt nur auf diesem Gerät.'
      : 'Vollbild geht hier nicht, dieser Browser bietet es nicht an.'
  }</p></div>`;
