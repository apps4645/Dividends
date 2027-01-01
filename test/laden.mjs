// Lädt die App-Dateien wie der Browser nacheinander in einen gemeinsamen Bereich, ohne Seite und ohne Netz.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
export const lies = (d) => readFileSync(new URL('../' + d, import.meta.url), 'utf8');
export function app(heute = '2026-06-15') {
  const Echt = Date;
  class Fest extends Echt {
    constructor(...a) {
      a.length ? super(...a) : super(heute + 'T12:00');
    }
    static now() {
      return new Echt(heute + 'T12:00').getTime();
    }
  }
  const c = vm.createContext({
    Date: Fest,
    console,
    document: { querySelector: () => null, querySelectorAll: () => [] },
    AbortSignal,
    localStorage: { getItem: () => null, setItem() {} },
    location: {},
    navigator: {},
  });
  for (const d of [
    'sperre',
    'daten',
    'rechnen',
    'vergleich',
    'geraet',
    'mosaik',
    'ansichten',
    'aktie',
    'bericht',
    'auswertung',
    'planen',
    'szenarien',
    'einzeln',
    'news',
    'suche',
    'airtable',
    'detail',
    'detail-depot',
    'dashboards',
    'investiert',
    'stand',
    'methoden',
  ])
    vm.runInContext(lies(`js/${d}.js`), c, { filename: d + '.js' });
  return (code) => vm.runInContext(code, c);
}
// Erfundene Beispieldaten
export const DATEN = {
  fx: [
    { Währung: 'USD', 'Kurs je Euro': 1.25 },
    { Währung: 'GBP', 'Kurs je Euro': 0.8 },
  ],
  aktien: [
    {
      Aktie: 'Muster AG',
      ISIN: 'DE1',
      Branche: 'Bau',
      Kurswährung: 'EUR',
      Kurs: 50,
      Kurstag: '2026-06-12',
      Vorjahreskurs: 40,
      'Gewinn erwartet': 5,
    },
    {
      Aktie: 'Sample Inc',
      ISIN: 'XX2',
      Branche: 'Handel',
      Kurswährung: 'USD',
      Kurs: 125,
      Kurstag: '2026-06-11',
      Quellensteuer: 0.15,
      Auffällig: '2027: Sonderzahlung entfällt\nTestnotiz',
    },
    {
      Aktie: 'Probe plc',
      ISIN: 'GB3',
      Branche: 'Bau',
      Kurswährung: 'Pence',
      Kurs: 400,
      Kurstag: '2026-06-12',
      'Dividende entfällt ab': '2027-01-01',
      Angebotstext: 'Angebot',
    },
  ],
  div: [
    {
      Aktie: 'Muster AG',
      'Ex-Tag': '2026-05-04',
      Zahltag: '2026-05-06',
      Betrag: 20,
      Währung: 'EUR',
      Status: 'gezahlt',
    },
    {
      Aktie: 'sample inc',
      'Ex-Tag': '2026-08-01',
      Zahltag: '2026-09-01',
      Betrag: 12.5,
      Währung: 'USD',
      Status: 'geschätzt',
    },
    {
      Aktie: 'Probe plc',
      'Ex-Tag': '2026-07-01',
      Zahltag: '2026-08-01',
      Betrag: 80,
      Währung: 'Pence',
      Status: 'angekündigt',
    },
    {
      Aktie: 'Probe plc',
      'Ex-Tag': '2027-07-01',
      Zahltag: '2027-08-01',
      Betrag: 80,
      Währung: 'Pence',
      Status: 'geschätzt',
    },
    {
      Aktie: 'Unbekannt',
      'Ex-Tag': '2026-07-01',
      Zahltag: '2026-08-01',
      Betrag: 99,
      Währung: 'EUR',
      Status: 'gezahlt',
    },
  ],
};
