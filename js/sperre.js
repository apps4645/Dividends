'use strict';
// Gerätesperre: Beim Öffnen fragt die App die Entsperrung des Geräts ab, also Fingerabdruck, Gesicht oder PIN (WebAuthn, ohne Server).
// Solange gesperrt ist, wird nichts gezeichnet. Die Daten auf dem Gerät sind dadurch nicht verschlüsselt.
// Steht als einzige Datei ohne „defer“ in index.html, damit schon vor dem ersten Bild feststeht, ob gesperrt ist.

// Eigener Eintrag im Speicher des Geräts, nur die Kennung des Schlüssels. Er geht nie an Airtable.
const SPERRE = 'dividenden-sperre',
  PAUSE = 5 * 60e3;
const sperrId = () => {
  try {
    return localStorage.getItem(SPERRE);
  } catch (e) {
    return null;
  }
};
let ZU = sperrId() !== null,
  // nach „App zurücksetzen“ darf nichts mehr gespeichert werden, auch nicht von einem laufenden Abgleich
  GELEERT = false,
  // seit wann die App im Hintergrund ist, 0 im Vordergrund
  HINTEN = 0,
  // die laufende Abfrage, eine neue bricht sie ab
  abfrage = null,
  gefragt = false;
if (ZU) document.documentElement.classList.add('gesperrt');

// ---- Entsperrung des Geräts ----
const zuText = (b) => btoa(String.fromCharCode(...new Uint8Array(b))),
  ausText = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)),
  zufall = (n) => crypto.getRandomValues(new Uint8Array(n));
// Das Gerät hat den Nutzer wirklich geprüft (UV) und nicht nur eine Berührung gesehen. Die Angaben stehen nach den 32 Byte der Adresse.
const geprueft = (daten) => !!daten && (new Uint8Array(daten)[32] & 4) === 4;
// '' wenn es geht, sonst der Grund als Satz
async function sperreGeht() {
  try {
    if (!navigator.credentials?.create || !globalThis.PublicKeyCredential)
      return 'Geht hier nicht: Dieser Browser kann die Entsperrung des Geräts nicht abfragen.';
    if (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) return '';
  } catch (e) {}
  return 'Geht hier nicht: Auf diesem Gerät ist keine Bildschirmsperre eingerichtet, oder der Browser darf sie nicht nutzen.';
}
function neueAbfrage() {
  abfrage?.abort();
  return (abfrage = new AbortController());
}
// Fragt genau den Schlüssel dieses Geräts ab. Wahr nur, wenn das Gerät die Prüfung bestätigt, bei Abbruch oder Fehler falsch.
async function bestaetigt(kennung) {
  const lauf = neueAbfrage();
  try {
    const a = await navigator.credentials.get({
      signal: lauf.signal,
      publicKey: {
        challenge: zufall(32),
        allowCredentials: [{ type: 'public-key', id: ausText(kennung), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return lauf === abfrage && !!a && zuText(a.rawId) === kennung && geprueft(a.response.authenticatorData);
  } catch (e) {
    return false;
  } finally {
    if (lauf === abfrage) abfrage = null;
  }
}
// Legt auf dem Gerät einen Schlüssel an und gibt seine Kennung zurück. '' bei Abbruch oder Fehler.
async function anlegen() {
  const lauf = neueAbfrage();
  let kennung = '';
  try {
    const a = await navigator.credentials.create({
      signal: lauf.signal,
      publicKey: {
        challenge: zufall(32),
        rp: { name: 'Dividenden' },
        user: { id: zufall(16), name: 'Dividenden', displayName: 'Dividenden' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'discouraged',
        },
        attestation: 'none',
        timeout: 60000,
      },
    });
    if (lauf !== abfrage || !a) return '';
    kennung = zuText(a.rawId);
    if (a.response.getAuthenticatorData) return geprueft(a.response.getAuthenticatorData()) ? kennung : '';
  } catch (e) {
    return '';
  } finally {
    if (lauf === abfrage) abfrage = null;
  }
  // ältere Browser verraten beim Anlegen nicht, ob geprüft wurde, dann gleich einmal abfragen
  return (await bestaetigt(kennung)) ? kennung : '';
}

// ---- Schalter in den Einstellungen ----
const sperrTeil = () =>
  `<div><label class="sch"><input type="checkbox" id="esp" ${sperrId() !== null ? 'checked' : ''} disabled>Mit Fingerabdruck oder PIN sperren</label><p class="mu">Schützt vor neugierigen Blicken. Die Daten auf dem Gerät werden dadurch nicht verschlüsselt.</p><p class="mu" id="esm" role="status"></p></div>`;
async function sperrSchalter() {
  const c = $('#esp'),
    grund = await sperreGeht();
  // Eine eingeschaltete Sperre muss sich ausschalten lassen, auch wenn das Gerät gerade nein sagt
  c.disabled = !!grund && !c.checked;
  if (grund) $('#esm')?.replaceChildren(grund);
  c.onchange = () => sperreStellen(c);
}
async function sperreStellen(c) {
  const an = c.checked,
    sag = (t) => $('#esm')?.replaceChildren(t);
  // bis zur Bestätigung bleibt der Schalter, wie er war
  c.checked = !an;
  c.disabled = true;
  sag('Bitte bestätige mit der Entsperrung deines Geräts.');
  const kennung = an ? await anlegen() : sperrId(),
    ok = an ? !!kennung : kennung === null || (await bestaetigt(kennung));
  let satz = `Nicht bestätigt. Die Sperre bleibt ${an ? 'aus' : 'an'}.`;
  // inzwischen gesperrt oder zurückgesetzt: dann gilt die Bestätigung nicht mehr
  if (ok && !ZU && !GELEERT)
    try {
      if (an) localStorage.setItem(SPERRE, kennung);
      else localStorage.removeItem(SPERRE);
      c.checked = an;
      satz = an
        ? 'Die Sperre ist an. Sie greift beim Öffnen und nach mehr als 5 Minuten im Hintergrund.'
        : 'Die Sperre ist aus.';
    } catch (e) {
      satz = `Das Speichern hat nicht geklappt. Die Sperre bleibt ${an ? 'aus' : 'an'}.`;
    }
  c.disabled = false;
  sag(satz);
}

// ---- Sperren und entsperren ----
// Baut den Sperrbildschirm mit dem übergebenen Inhalt auf. Er enthält nie Daten aus dem Depot.
function sperrBild(h) {
  let e = $('#zu');
  if (!e) {
    e = document.createElement('div');
    e.id = 'zu';
    e.setAttribute('role', 'main');
    document.body.append(e);
  }
  e.innerHTML = h;
}
function sperrStart(satz = '') {
  sperrBild(
    `<div><img src="icon-192.png" alt="" width="88" height="88"><h1>Dividenden</h1><p id="zum" role="status">${satz}</p><button class="b v" id="zua">Entsperren</button></div><button class="b" id="zur">App zurücksetzen</button>`,
  );
  $('#zua').onclick = () => entsperren();
  $('#zur').onclick = zuruecksetzen;
}
function sperren() {
  ZU = true;
  gefragt = false;
  abfrage?.abort();
  document.documentElement.classList.add('gesperrt');
  if ($('#d').open) $('#d').close();
  for (const s of ['#d', '#m', '#n']) $(s).innerHTML = '';
  sperrStart();
  vonSelbst();
}
async function entsperren() {
  gefragt = true;
  const kennung = sperrId();
  $('#zum').textContent = '';
  const ok = kennung !== null && (await bestaetigt(kennung));
  if (!ZU || GELEERT) return;
  if (ok) return aufmachen();
  // eine neuere Abfrage läuft schon
  if (abfrage) return;
  const grund = await sperreGeht();
  if (ZU && !abfrage && $('#zum'))
    $('#zum').textContent = grund || 'Nicht entsperrt. Tippe auf „Entsperren“, um es noch einmal zu versuchen.';
}
function aufmachen() {
  ZU = false;
  HINTEN = document.hidden ? Date.now() : 0;
  $('#zu')?.remove();
  document.documentElement.classList.remove('gesperrt');
  // beim Start liest die App ihre Daten erst jetzt
  if (bereit) zeig();
  else verbinden();
}
// Einmal je Sperre fragt die App von selbst, danach nur noch über den Knopf. Sonst käme nach jedem Abbruch gleich die nächste Abfrage.
function vonSelbst() {
  if (ZU && !gefragt && !document.hidden && $('#zua')) entsperren();
}

// ---- Notausgang ----
function zuruecksetzen() {
  abfrage?.abort();
  gefragt = true;
  const d = lies(),
    n = Math.max(OFFEN.length, Array.isArray(d.OFFEN) ? d.OFFEN.length : 0);
  sperrBild(
    `<div class="frage" role="alertdialog" aria-labelledby="zuf" aria-describedby="zut"><h1 id="zuf">App zurücksetzen?</h1><div id="zut">${
      n
        ? `<p class="warn"><b>${n === 1 ? 'Eine Änderung ist' : n + ' Änderungen sind'} noch nicht in Airtable gespeichert.</b> ${n === 1 ? 'Sie geht' : 'Sie gehen'} dabei verloren.</p>`
        : ''
    }<p>Das löscht deine Daten, Einstellungen, gespeicherte Szenarien und den Airtable-Schlüssel, aber nur auf diesem Gerät. In Airtable wird nichts gelöscht.</p><p>Danach ist die Sperre aus. Um deine Daten wieder zu laden, trägst du den Airtable-Schlüssel neu ein.</p></div><button class="b v" id="zul">Auf diesem Gerät löschen</button><button class="b" id="zub">Abbrechen</button></div>`,
  );
  $('#zul').onclick = allesWeg;
  $('#zub').onclick = () => sperrStart();
  $('#zub').focus();
}
// Nur die eigenen Einträge: Unter derselben Adresse können andere Apps liegen
function allesWeg() {
  GELEERT = true;
  try {
    localStorage.removeItem(LS);
    localStorage.removeItem(LSD);
    localStorage.removeItem(SPERRE);
  } catch (e) {}
  location.reload();
}

// ---- Hintergrund und Start ----
function zeitPruefen() {
  const weg = Date.now() - HINTEN;
  // eine zurückgestellte Uhr soll die Sperre nicht umgehen
  if (HINTEN && !ZU && sperrId() !== null && (weg > PAUSE || weg < 0)) sperren();
}
function sichtbarkeit() {
  if (document.hidden) {
    HINTEN = Date.now();
    // möglichst schon im Hintergrund sperren, dann ist beim Zurückkehren nichts mehr zu sehen
    setTimeout(() => document.hidden && zeitPruefen(), PAUSE + 1000);
    return;
  }
  zeitPruefen();
  // nach langer Zeit auf dem Sperrbildschirm wieder von selbst fragen
  if (ZU && HINTEN && Date.now() - HINTEN > PAUSE && !abfrage) gefragt = false;
  HINTEN = 0;
  // über Nacht gesperrt: neu laden, damit die App mit dem heutigen Datum rechnet
  if (ZU && datumHeute() !== heute) return location.reload();
  vonSelbst();
}
function sperreStarten() {
  if (document.hidden) HINTEN = Date.now();
  document.addEventListener('visibilitychange', sichtbarkeit);
  addEventListener('pageshow', (e) => e.persisted && sichtbarkeit());
  // in einem anderen Fenster zurückgesetzt oder ausgeschaltet
  addEventListener('storage', (e) => {
    const leer = e.key === null || (e.key === LS && e.newValue === null);
    if (leer) GELEERT = true;
    if (leer || (ZU && sperrId() === null)) location.reload();
  });
  if (!ZU) return verbinden();
  // die gewählten Farben, sonst nichts aus dem Speicher
  const modus = lies().E?.modus;
  document.documentElement.classList.toggle('hell', modus === 'hell');
  document.documentElement.classList.toggle('dunkel', modus === 'dunkel');
  sperrStart();
  vonSelbst();
}
