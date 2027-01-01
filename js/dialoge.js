'use strict';
// Kauf eintragen und Einstellungen.

// ---- Dialoge ----
let F = null;
function kauf(k) {
  if (E.eins) return gesperrt();
  F = k
    ? { ...k }
    : {
        id: 'k' + Date.now().toString(36),
        neu: 1,
        w:
          S.tab === 'wert' ? S.wert : Object.entries(WERTE).sort((a, b) => a[1].n.localeCompare(b[1].n))[0]?.[0] || '+',
        s: '',
        k: '',
        g: '',
        d: heute,
        art: 'k',
        mon: [],
      };
  const own = [...new Set(K.filter((x) => !WERTE[x.w] && x.name).map((x) => x.w))];
  const t = (x) => (x === '' || x == null ? '' : String(x).replace('.', ','));
  $('#d').innerHTML =
    `<form id="kf" novalidate><h1 style="font-size:26px">${F.neu ? 'Kauf eintragen' : 'Kauf ändern'}</h1>
  <label class="f">Wert<select id="fw">${Object.entries(WERTE)
    .sort((a, b) => a[1].n.localeCompare(b[1].n))
    .map(([k, w]) => `<option value="${esc(k)}">${esc(w.n)}</option>`)
    .join(
      '',
    )}${own.map((o) => `<option value="${esc(o)}">${esc(holeWert(o).n)}</option>`).join('')}<option value="+">Anderer Wert</option></select></label>
  <div id="fo" hidden style="display:contents"></div>
  <label class="f h">Art<select id="fa"><option value="k">Kauf</option><option value="v">Verkauf</option></select></label><label class="f h">Datum<input id="fd" type="date" required min="2000-01-01" max="${datumHeute()}" value="${esc(F.d)}"></label>
  <label class="f h">Stück<input id="fs" inputmode="decimal" required value="${t(F.s)}"></label><label class="f h">Kurs je Aktie in €<input id="fk" inputmode="decimal" placeholder="falls bekannt" value="${t(F.k || '')}"></label>
  <label class="f">Gebühren in €, nur für die Steuer beim Verkauf<input id="fg" inputmode="decimal" value="${t(F.g || '')}"></label>
  <div class="erg" id="fe"></div><p id="ff" role="alert" style="font-weight:600"></p>
  <button class="b v" style="height:52px">Speichern</button><button type="button" class="b" data-a="zu">Abbrechen</button>${F.neu ? '' : '<button type="button" class="b" data-a="del">Kauf löschen</button>'}</form>`;
  $('#fw').value = F.w;
  $('#fa').value = F.art || 'k';
  if (!$('#fw').value) $('#fw').selectedIndex = 0;
  feld();
  if (!$('#d').open) $('#d').showModal();
}
function feld() {
  const nj = naechstesJahr(),
    o = $('#fw').value === '+',
    b = $('#fo');
  if (o && !b.innerHTML)
    b.innerHTML = `<label class="f" style="grid-column:1/-1">Name<input id="on" maxlength="60"></label><label class="f h">Dividende je Zahlung in €<input id="od" inputmode="decimal"></label><label class="f h">Kurs heute in €<input id="ok" inputmode="decimal"></label><div style="grid-column:1/-1"><b style="font-size:15px">Zahlt im</b><div class="mon">${M.map((m, i) => `<button type="button" class="b" data-a="mo" data-v="${i + 1}" aria-pressed="${F.mon.includes(i + 1)}">${m.slice(0, 3)}</button>`).join('')}</div></div>`;
  if (!o) b.innerHTML = '';
  const s = zahl($('#fs').value),
    k = num($('#fk').value),
    id = $('#fw').value;
  let d = 0;
  if (o) d = num($('#od').value) * F.mon.length;
  else d = dpsJahr(id, nj);
  $('#fe').innerHTML =
    $('#fa').value === 'v'
      ? `Erlös<b>${eur(s * k)}</b>`
      : `Bringt voraussichtlich<b>${eur(s * d)} im Jahr ${nj}</b>${s * k ? eur(s * k) + ' Einsatz' : 'Kaufkurs fehlt'}${s * k ? `, ${de(((s * d) / (s * k)) * 100, 1)} % Dividendenrendite` : ''}, brutto`;
}
function speichern(e) {
  e.preventDefault();
  const f = $('#ff'),
    s = zahl($('#fs').value),
    k = num($('#fk').value),
    o = $('#fw').value === '+';
  if (!bereit) return (f.textContent = 'Einen Moment, deine Daten laden noch.');
  if (!(s > 0 && k >= 0)) return (f.textContent = 'Bitte die Stückzahl als Zahl über 0 eintragen.');
  const n = { w: $('#fw').value, s, k, g: num($('#fg').value), d: $('#fd').value, art: $('#fa').value };
  if (!n.d) return (f.textContent = 'Bitte ein Datum wählen.');
  if (n.d > datumHeute())
    return (f.textContent = 'Das Datum liegt in der Zukunft. Trag den Kauf ein, sobald er ausgeführt ist.');
  // auch die bisherige Aktie prüfen, falls der Eintrag einer anderen zugeordnet wird
  const danach = [...K.filter((x) => x.id !== F.id), n],
    leer = zuVielVerkauft(danach, n.w) || zuVielVerkauft(danach, F.w);
  if (leer) return (f.textContent = `Das passt nicht: Am ${dat(leer, 1)} wären mehr Stücke verkauft, als du hattest.`);
  if (o) {
    if (!$('#on').value.trim() || !(num($('#od').value) > 0) || !F.mon.length)
      return (f.textContent = 'Bitte Name, Dividende und mindestens einen Zahlmonat angeben.');
    Object.assign(n, {
      w: 'w' + F.id,
      name: $('#on').value.trim(),
      dps: num($('#od').value),
      kurs: num($('#ok').value) || k,
      mon: [...F.mon].sort((a, b) => a - b),
    });
  } else if (!WERTE[n.w]) {
    const v = K.find((x) => x.w === n.w && x.name);
    if (v) Object.assign(n, { name: v.name, dps: v.dps, kurs: v.kurs, mon: v.mon });
  }
  const id = F.id;
  const rid = K.find((x) => x.id === id)?.rid,
    // „angenommen“ bleibt stehen, solange der Tag derselbe ist
    neu = { ...n, id, ...(rid ? { rid } : {}), ...(F.an && F.d === n.d ? { an: 1 } : {}) };
  K = [...K.filter((x) => x.id !== id), neu];
  $('#d').close();
  zeig();
  vormerken('set', neu);
}
const stand = () =>
  DATEN
    ? `Zuletzt geladen: ${new Date(Math.max(DATEN.zeit, TZEIT)).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}. ${kursText()}. Kurse lädt die App täglich, neu eingetragene Dividenden einmal pro Woche oder sofort mit „Daten aktualisieren“.`
    : 'Noch nichts geladen.';
const zeileP = (ok, t) =>
  `<p><b aria-hidden="true">${ok === null ? '–' : ok ? '✓' : '✗'}</b><span>${ok === null ? '' : `<span style="position:absolute;opacity:0;pointer-events:none">${ok ? 'In Ordnung: ' : 'Fehler: '}</span>`}${esc(t)}</span></p>`;
let prueft = false;
const sperre = (an) => {
    prueft = an;
    document.querySelectorAll('[data-a=aktu],[data-a=pruef]').forEach((b) => (b.disabled = an));
  },
  ausgabe = (h) => {
    const e = $('#erg');
    if (e) e.innerHTML = h;
  };
function schluessel() {
  const t = $('#eto').value.trim();
  if (!t) {
    ausgabe(zeileP(false, 'Trag zuerst deinen Airtable-Schlüssel ein.'));
    return false;
  }
  if (t !== TOKEN) {
    TOKEN = t;
    merke();
  }
  return true;
}
async function aktualisieren() {
  if (prueft || !schluessel()) return;
  sperre(true);
  ausgabe('<p><span></span><span>Daten werden geladen.</span></p>');
  await abgleich(true);
  if (meldung) ausgabe(zeileP(false, meldung));
  else
    ausgabe(
      zeileP(
        true,
        `Aktualisiert: ${Object.keys(WERTE).length} Aktien, ${DATEN.div.length} Dividenden von ${J0} bis ${J1}, ${K.length} Transaktionen. ${kursText()}.`,
      ),
    );
  const e = $('#est');
  if (e) e.innerHTML = stand();
  sperre(false);
}
// Prüft jede Tabelle einzeln. Der Schreibtest trägt in einer Zeile denselben Aktiennamen noch einmal ein und ändert damit nichts.
async function pruefen() {
  if (prueft || !schluessel()) return;
  sperre(true);
  let h = '';
  const add = (ok, t) => {
    h += zeileP(ok, t);
    ausgabe(h);
  };
  ausgabe('<p><span></span><span>Verbindung wird geprüft.</span></p>');
  const grund = (e) =>
    e instanceof TypeError
      ? 'keine Verbindung zum Internet oder zu Airtable'
      : {
          401: 'Schlüssel ungültig',
          403: 'keine Berechtigung oder Tabelle fehlt',
          404: 'keine Berechtigung oder Tabelle fehlt',
          429: 'Airtable bremst gerade, bitte später noch einmal',
        }[e.status] || e.message;
  let gut = 0,
    zeile = null,
    stop = false;
  for (const n of ['Aktien', 'Dividenden', 'Wechselkurse', TR]) {
    try {
      const d = await at(encodeURIComponent(n) + '?pageSize=' + (n === 'Aktien' ? 100 : 1));
      gut++;
      if (n === 'Aktien') {
        const t = d.records
          .map((x) => x.fields.Kurstag)
          .filter(istTag)
          .sort()
          .at(-1);
        add(true, `Tabelle „Aktien“ lesbar${t ? `, neuester Kurs vom ${tagLang(t)}` : ', aber noch ohne Kurse'}`);
      } else add(true, `Tabelle „${n}“ lesbar${d.records.length ? '' : ', aber leer'}`);
      if (n === TR) zeile = d.records.find((x) => x.fields.Aktie) || null;
    } catch (e) {
      add(false, `Tabelle „${n}“: ${grund(e)}`);
      if (e instanceof TypeError || e.status === 401) {
        stop = true;
        break;
      }
    }
  }
  if (!stop) {
    if (!zeile) add(null, 'Schreiben nicht geprüft, weil keine Transaktion da ist');
    else
      try {
        await at(TR + '/' + zeile.id, {
          method: 'PATCH',
          body: JSON.stringify({ fields: { Aktie: zeile.fields.Aktie } }),
        });
        gut++;
        add(true, 'Transaktionen lassen sich speichern');
      } catch (e) {
        add(
          false,
          'Speichern: ' +
            (e.status === 403 || e.status === 404
              ? 'dem Schlüssel fehlt das Schreibrecht (data.records:write)'
              : grund(e)),
        );
      }
  }
  h =
    `<p style="display:block;font-weight:700">${gut === 5 || (gut === 4 && !zeile && !stop) ? 'Die Verbindung funktioniert.' : 'Die Verbindung funktioniert nicht vollständig.'}</p>` +
    h;
  ausgabe(h);
  sperre(false);
}
function einst() {
  $('#d').innerHTML = `<form id="ef"><h1 style="font-size:26px">Einstellungen</h1>
  <h2 class="erst">App</h2><div style="display:grid;gap:8px"><button type="button" class="b" data-a="app">App aktualisieren</button><p class="mu">Installiert ist Version ${VERSION}.</p><div class="pruef" id="erg2" role="status"></div>${sperrTeil()}</div>
  <h2>Airtable</h2><div style="display:grid;gap:8px"><button type="button" class="b" data-a="aktu">Daten aktualisieren</button><p class="mu" id="est">${stand()}</p><a class="b" href="https://claude.ai/scheduled-task" target="_blank" rel="noopener noreferrer">Neue Dividenden suchen</a><p class="mu">Öffnet deine geplanten Aufgaben in Claude. Tippe dort auf „Dividenden prüfen“ und starte sie. Wenn der Bericht da ist, tippe hier auf „Daten aktualisieren“. Von selbst läuft die Prüfung jeden Montagmorgen.</p><button type="button" class="b" data-a="pruef">Verbindung prüfen</button><div class="pruef" id="erg" role="status"></div></div>
  <label class="f">Airtable-Schlüssel<input id="eto" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(TOKEN)}"></label>
  <h2>Aussehen</h2>
  <div><b>Ansicht</b>${wahl(
    'ansicht',
    'Ansicht',
    GERAETE[E.ansicht] ? E.ansicht : 'auto',
    [['auto', 'Auto'], ...Object.entries(GERAETE)],
    'margin-top:6px',
  )}<p class="mu" id="eans" style="margin-top:8px">${ansichtText()}</p></div>
  ${vollTeil()}
  <div style="margin-top:14px"><b>Farben</b>${wahl(
    'modus',
    'Farben',
    E.modus,
    [
      ['auto', 'Auto'],
      ['hell', 'Hell'],
      ['dunkel', 'Dunkel'],
    ],
    'margin-top:6px',
  )}</div>
  <div style="margin-top:14px"><b>Werte</b>${wahl(
    'eins',
    'Werte',
    E.eins ? 1 : '',
    [
      ['', 'Reale Werte'],
      [1, 'Je eine Aktie'],
    ],
    'margin-top:6px',
  )}<p class="mu" style="margin-top:8px">„Je eine Aktie“ zeigt dein Depot so, als hättest du von jeder Firma genau eine Aktie. Gut zum Vorzeigen. Die Einstellung gilt nur auf diesem Gerät, deine echten Daten bleiben unverändert.</p></div>
  <h2>Steuern</h2><label class="f">Sparer-Pauschbetrag (Freistellungsauftrag) in €<input id="efr" inputmode="numeric" value="${E.frei}"></label><label class="sch"><input type="checkbox" id="eka" ${E.ki ? 'checked' : ''}>Kirchensteuer abziehen</label><label class="f" id="ekl" ${E.ki ? '' : 'hidden'}>Satz<select id="eki"><option value="0.09">9 %, meiste Länder</option><option value="0.08">8 %, Bayern und BW</option></select></label>
  <p class="mu">Netto zieht 25 % Kapitalertragsteuer, 5,5 % Solidaritätszuschlag darauf und Kirchensteuer ab, sobald der Freistellungsauftrag verbraucht ist. Ausländische Quellensteuer rechnet die App so an, wie sie je Aktie in Airtable steht. Bei Aktienfonds und ETFs bleiben 30 % der Ausschüttung steuerfrei. Es gilt für ein Privatdepot und ersetzt keine Steuerberatung.</p><button class="b v" style="height:52px">Fertig</button></form>`;
  sperrSchalter();
  $('#eki').value = String(E.ki || 0.09);
  $('#eka').onchange = () => {
    $('#ekl').hidden = !$('#eka').checked;
  };
  if (!$('#d').open) $('#d').showModal();
}
