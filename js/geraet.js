'use strict';
// Ansicht für Handy, Tablet und Desktop. Auf breiten Bildschirmen stehen die Abschnitte in Spalten, quer kommt die Leiste an die Seite.

const GERAETE = { mobil: 'Mobil', tablet: 'Tablet', desktop: 'Desktop' };
// Ab diesen Breiten passen zwei Spalten und die Leiste an der Seite. Darunter bleibt es bei der Handy-Ansicht.
const AB_BREIT = 760,
  AB_SEITE = 1120,
  LUECKE = 32;
// art: Ansicht, breit: mehrere Spalten, seite: Breite der Leiste links, spalten: Breite jeder Spalte, innen: ganze Breite, hoch: Fensterhöhe
const HANDY = { art: 'mobil', breit: false, seite: 0, spalten: [350], innen: 350, hoch: 800 };
let LAGE = HANDY;
// Welche Ansicht gilt: die gewählte, sonst nach Größe und Bedienung. klein ist die kürzere Seite des Geräts.
const geraet = (gewaehlt, breite, klein, finger) =>
  breite < AB_BREIT ? 'mobil' : GERAETE[gewaehlt] ? gewaehlt : klein < 600 ? 'mobil' : finger ? 'tablet' : 'desktop';
// Übersicht und manche Dashboards haben links ein großes Bild und rechts eine schmale Spalte
const grossesBild = () => S.tab === 'start' || (S.tab === 'dash' && ['geld', 'matrix', 'karte'].includes(S.dash));
function masse(gewaehlt, breite, klein, finger, hoch) {
  const art = geraet(gewaehlt, breite, klein, finger);
  if (art === 'mobil') return HANDY;
  const seite = breite < AB_SEITE ? 0 : art === 'tablet' ? 212 : 236,
    innen = Math.min(art === 'tablet' ? 1280 : 1560, breite - seite - 2 * LUECKE),
    teile = grossesBild() ? [seite ? 1.6 : 1.35, 1] : art === 'desktop' && innen >= 1240 ? [1, 1, 1] : [1, 1],
    platz = (innen - LUECKE * (teile.length - 1)) / teile.reduce((a, t) => a + t);
  return { art, breit: true, seite, spalten: teile.map((t) => Math.floor(t * platz)), innen, hoch };
}
// Misst das Fenster und stellt die Gestaltung darauf ein. Die Höhe wird nur mit einer neuen Breite gemessen, sonst würde die Bildschirmtastatur stören.
function einmessen() {
  const w = document.documentElement,
    breite = w.clientWidth;
  LAGE = masse(
    E.ansicht,
    breite,
    Math.min(screen.width, screen.height),
    matchMedia('(pointer: coarse)').matches,
    LAGE.breit && LAGE.fenster === breite ? LAGE.hoch : w.clientHeight,
  );
  LAGE = { ...LAGE, fenster: breite };
  w.classList.toggle('breit', LAGE.breit);
  w.classList.toggle('seite', LAGE.seite > 0);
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
// Zeichen für die Leiste an der Seite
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
  LAGE.seite
    ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ZEICHEN[tab]}</svg>`
    : '';
const ansichtText = () =>
  `Gerade siehst du die Ansicht „${GERAETE[LAGE.art]}“. „Auto“ erkennt das Gerät selbst. Die Auswahl gilt nur auf diesem Gerät${document.documentElement.clientWidth < AB_BREIT ? ', und auf schmalen Bildschirmen bleibt es bei „Mobil“' : ''}.`;
