'use strict';
// Szenarien: gespeicherte Pläne aus „Umschichten ausprobieren“. Sie liegen nur auf dem Gerät, wie der Plan selbst.

// [{ id, name, plan }], PLAN.sz ist die Kennung des geöffneten Szenarios
let SZ = [];
// Nur was der Nutzer eingegeben hat. Stückzahlen aus Prozenten rechnet die App jedes Mal neu.
const szPlan = (p) => ({
  geld: p.geld,
  mon: Object.fromEntries(Object.entries(p.mon || {}).sort()),
  l: p.l.map(({ id, art, w, s, p: teil, name, kurs, dps, mon }) => ({
    id,
    art,
    w,
    ...(teil > 0 ? { p: teil } : { s }),
    ...(name ? { name, kurs, dps, mon } : {}),
  })),
});
const szGleich = (a, b) => JSON.stringify(szPlan(a)) === JSON.stringify(szPlan(b));
const planLeer = () => !PLAN.l.length && !PLAN.geld;
const szAktiv = () => SZ.find((s) => s.id === PLAN.sz);
// Ginge beim Öffnen eines anderen Szenarios etwas verloren?
const szUngesichert = () => !planLeer() && !(szAktiv() && szGleich(szAktiv().plan, PLAN));
const szMitName = (name) => SZ.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
const szName = (s) => `„${esc(s.name)}“`;

// Beim Start zurücklesen, was auf dem Gerät liegt
const szLesen = (l) => {
  SZ = (Array.isArray(l) ? l : [])
    .map((s) => ({ id: String(s?.id || ''), name: String(s?.name || ''), plan: planPruefen(s?.plan) }))
    .filter((s) => s.id && s.name && s.plan);
};

// ---- Leiste auf der Seite ----
function szLeiste() {
  const s = szAktiv();
  if (planLeer() && !SZ.length) return '';
  return `<div class="szl">${s && !planLeer() ? `<p>Szenario ${szName(s)}${szUngesichert() ? ', geändert' : ''}</p>` : ''}${planLeer() ? '' : '<button class="b" data-a="szneu">Szenario speichern</button>'}${SZ.length ? `<button class="b" data-a="szliste">Gespeicherte (${SZ.length})</button>` : ''}</div>`;
}

// ---- Speichern ----
function szFenster() {
  let n = SZ.length + 1;
  while (szMitName(`Szenario ${n}`)) n++;
  $('#d').innerHTML =
    `<form id="szf"><h1 style="font-size:26px">Szenario speichern</h1><label class="f">Name<input id="szn" maxlength="40" autocomplete="off" value="${esc(szAktiv()?.name || `Szenario ${n}`)}"></label><p class="mu" id="szt"></p><p id="szm" role="alert" style="font-weight:600"></p><button class="b v" id="szk" style="height:52px"></button><button type="button" class="b" data-a="zu">Abbrechen</button></form>`;
  szFeld();
  if (!$('#d').open) $('#d').showModal();
}
// Gleicher Name überschreibt, ein neuer legt ein weiteres Szenario an. Der Knopf sagt vorher, was passiert.
function szFeld() {
  const da = szMitName($('#szn').value);
  $('#szk').textContent = da ? `„${da.name}“ überschreiben` : 'Als neues Szenario speichern';
  $('#szt').textContent = da
    ? 'Mit einem anderen Namen legst du ein weiteres Szenario an.'
    : 'Nur auf diesem Gerät, nicht in Airtable.';
  $('#szm').textContent = '';
}
function szSpeichern(e) {
  e.preventDefault();
  const name = $('#szn').value.trim(),
    da = szMitName(name);
  if (!name) return ($('#szm').textContent = 'Bitte einen Namen eintragen.');
  const s = { id: da?.id || 's' + Date.now().toString(36), name: da?.name || name, plan: szPlan(PLAN) };
  SZ = da ? SZ.map((x) => (x === da ? s : x)) : [...SZ, s];
  PLAN = { ...PLAN, sz: s.id };
  $('#d').close();
  planMerke();
}

// ---- Liste ----
// Kurz, was drinsteckt: neues Geld, Verkäufe und Käufe
const szText = (p) => {
  const namen = (art) =>
    p.l
      .filter((x) => x.art === art)
      .map((x) => `${esc(planName(x))}${x.p > 0 ? ` ${prozentText(x.p)}` : ''}`)
      .join(', ');
  return [
    p.geld > 0 && `${eur(p.geld, 0)} neues Geld`,
    namen('v') && `Verkauf ${namen('v')}`,
    namen('k') && `Kauf ${namen('k')}`,
  ]
    .filter(Boolean)
    .join('<br>');
};
// weg: Kennung des Szenarios, bei dem gerade gefragt wird, ob es gelöscht werden soll
function szListe(weg) {
  const zeile = (s) => {
    if (s.id === weg)
      return `<div class="szz"><p><b>${szName(s)} löschen?</b><br><span class="mu">Das lässt sich nicht rückgängig machen.</span></p><div class="szk"><button class="b v" data-a="szloesch" data-v="${esc(s.id)}">Löschen</button><button class="b" data-a="szliste">Behalten</button></div></div>`;
    const w = planWirkung(planRechnung(s.plan), s.plan.mon);
    return `<div class="szz"><b>${esc(s.name)}${s.id === PLAN.sz && !planLeer() ? ' <span class="mu">(offen)</span>' : ''}</b><span class="mu">${szText(s.plan)}</span><div class="kz">${planKacheln(w)}</div><div class="szk"><button class="b v" data-a="szauf" data-v="${esc(s.id)}">Öffnen</button><button class="b" data-a="szweg" data-v="${esc(s.id)}" aria-label="${esc(s.name)} löschen">Löschen</button></div></div>`;
  };
  $('#d').innerHTML =
    `<div id="szs">${kopfBn('Szenarien')}${gezeigt(() => SZ.map(zeile).join(''))}<p class="mu">Gerechnet mit den Kursen und Dividenden von heute. Die Szenarien liegen nur auf diesem Gerät.</p><button class="b" data-a="zu">Schließen</button></div>`;
  if (!$('#d').open) $('#d').showModal();
}
function szFrage(s) {
  $('#d').innerHTML =
    `<div id="szs"><h1 style="font-size:26px">${szName(s)} öffnen?</h1><p>Dein jetziger Plan ist nicht gespeichert und geht dabei verloren.</p><button class="b v" data-a="szneu">Erst speichern</button><button class="b" data-a="szja" data-v="${esc(s.id)}">Ohne Speichern öffnen</button><button class="b" data-a="szliste">Zurück</button></div>`;
}
function szOeffnen(s) {
  PLAN = { ...planPruefen(s.plan), sz: s.id };
  PVOR = null;
  $('#d').close();
  scrollTo(0, 0);
  planMerke();
}
function szLoeschen(id) {
  SZ = SZ.filter((s) => s.id !== id);
  if (SZ.length) szListe();
  else $('#d').close();
  planMerke();
}
