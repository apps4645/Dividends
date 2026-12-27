'use strict';
// Ansicht „Je eine Aktie“: zeigt das Depot so, als läge von jeder Firma genau eine Aktie darin. So lässt es sich vorzeigen,
// ohne das Vermögen zu verraten. Umgerechnet wird nur beim Zeichnen. K, Speicher und Airtable behalten immer die echten Stückzahlen.

// Auf dieses Raster gerundet ergeben Summen exakt 1 oder 0, sonst blieben nach einem Verkauf winzige Reste übrig
const RASTER = 2 ** 30;
// Teiler einer Aktie: der heutige Bestand, bei verkauften der höchste. Eine Abspaltung richtet sich nach der Aktie, aus der sie stammt.
function teiler(id) {
  let s = 0,
    hoch = 0;
  for (const k of inReihe(K.filter((k) => k.w === (herkunft(id) || id)))) {
    s += k.art === 'v' ? -k.s : k.s;
    hoch = Math.max(hoch, s);
  }
  return s > 1e-9 ? s : hoch || 1;
}
function jeEine() {
  const stand = {},
    teil = {};
  return inReihe(K).map((k) => {
    const t = (teil[k.w] ??= teiler(k.w)),
      q = (stand[k.w] ??= { echt: 0, eins: 0 }),
      vorher = q.eins;
    q.echt += k.art === 'v' ? -k.s : k.s;
    q.eins = Math.round((q.echt / t) * RASTER) / RASTER;
    return { ...k, s: Math.abs(q.eins - vorher), g: (k.g || 0) / t };
  });
}
// Zeichnet f, je nach Einstellung mit den echten Stückzahlen oder mit je einer Aktie
const gezeigt = (f) => (E.eins ? mitK(jeEine(), f) : f());
// Beträge unter dieser Grenze gelten als null
const kleinst = () => (E.eins ? 0.005 : 0.5);
function gesperrt() {
  $('#d').innerHTML =
    '<div class="det"><h1>Gerade nicht möglich</h1><p>Du siehst dein Depot mit je einer Aktie. Käufe eintragen, ändern und Umschichten geht nur mit den realen Werten. Umschalten kannst du in den Einstellungen unter „Aussehen“.</p><div class="fuss"><button class="b v" data-a="zu">Schließen</button></div></div>';
  if (!$('#d').open) $('#d').showModal();
}
