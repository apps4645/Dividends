// Gemeinsames der Läufe bei GitHub: Airtable lesen und schreiben, Fehler zählen.
// Die Protokolle sind öffentlich: nie Namen, Kürzel, Suchbegriffe, Kurse oder Anzahlen ausgeben, nur Zeilennummern.
const BASIS = 'appM0aYNN0tbdqS6Y',
  KEY = process.env.AIRTABLE_TOKEN,
  // Die Adressen lassen sich für Tests umlenken
  AT = process.env.AT_URL || 'https://api.airtable.com/v0/';
export const PAUSE = +(process.env.PAUSE || 1500);

// Fehler, deren Text ins öffentliche Protokoll darf
export class Info extends Error {}
export const kurz = (e) => (e instanceof Info ? e.message : 'nicht erreichbar oder unlesbar'),
  warte = (ms) => new Promise((r) => setTimeout(r, ms)),
  tagVon = (ms) => new Date(ms).toISOString().slice(0, 10),
  vorTagen = (n) => tagVon(Date.now() - n * 864e5),
  rund = (x) => +x.toFixed(4);
let fehler = 0;
export async function versuche(was, f) {
  try {
    return await f();
  } catch (e) {
    fehler++;
    console.log(`! ${was}: ${kurz(e)}`);
  }
}

async function at(pfad, o = {}) {
  const a = await fetch(AT + BASIS + '/' + pfad, {
    ...o,
    headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!a.ok) throw new Info('Airtable HTTP ' + a.status);
  await warte(250);
  return a.json();
}
export async function lesen(tabelle) {
  const l = [];
  let ab = '';
  do {
    const d = await at(`${tabelle}?pageSize=100${ab && '&offset=' + encodeURIComponent(ab)}`);
    l.push(...d.records);
    ab = d.offset || '';
  } while (ab);
  return l;
}
// Airtable nimmt höchstens zehn Zeilen auf einmal
export async function schreiben(tabelle, zeilen, mehr = {}) {
  for (let i = 0; i < zeilen.length; i += 10)
    await at(tabelle, { method: 'PATCH', body: JSON.stringify({ ...mehr, records: zeilen.slice(i, i + 10) }) });
}

// Führt [Name, Aufgabe] nacheinander aus. Einen roten Lauf meldet GitHub per E-Mail.
export async function start(...aufgaben) {
  if (!KEY) return console.log('Es fehlt noch das Secret AIRTABLE_TOKEN. Nichts zu tun.');
  for (const [name, f] of aufgaben) await versuche(name, f);
  if (fehler) process.exitCode = 1;
}
