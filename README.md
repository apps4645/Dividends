# Dividenden-App

Web-App für einen persönlichen Dividendenkalender. Alle Daten liegen in einer privaten Airtable-Base, hier liegt nur der Programmcode. Reines HTML, CSS und JavaScript, ohne Baukasten und ohne Übersetzungsschritt.

## Aufbau

| Datei                                 | Aufgabe                                                           |
| ------------------------------------- | ----------------------------------------------------------------- |
| `js/daten.js`                         | Zustand, Zahlenformate, Einlesen der Airtable-Tabellen            |
| `js/rechnen.js`                       | Bestand, Termine, Steuern. Zeichnet nichts                        |
| `js/ansichten.js`, `js/auswertung.js` | gemeinsame Bausteine, Analyse, Ausblick, Depotauswertung          |
| `js/aktie.js`                         | Seite einer Aktie                                                 |
| `js/mosaik.js`                        | Farben, Kacheln, Übersicht, Kalender, Depot                       |
| `js/detail.js`, `js/detail-depot.js`  | Detailfenster und Firmenprofil, je Fenster eine Funktion          |
| `js/news.js`                          | Schlagzeilen in Übersicht, Aktie und eigener Ansicht              |
| `js/airtable.js`                      | Speichern auf dem Gerät, Abgleich mit Airtable samt Warteschlange |
| `js/dialoge.js`, `js/version.js`      | Kauf eintragen, Einstellungen, App-Aktualisierung                 |
| `js/start.js`                         | Klicks und Programmstart, wird zuletzt geladen                    |
| `css/`                                | `basis.css` für alles, `mosaik.css` für Kacheln und Kalender      |
| `sw.js`                               | hält die App auf dem Gerät bereit                                 |
| `kurse.mjs`, `news.mjs`               | tägliche Läufe bei GitHub, `hilfe.mjs` enthält das Gemeinsame     |

Die Skripte teilen sich einen gemeinsamen Bereich und werden in der Reihenfolge aus `index.html` geladen.

## Rechenregeln

- Renditen zählen nur Dividenden, die wirklich angefallen sind. Unterjährige Käufe zählen ab dem Kauftag.
- Frühere Jahre werden am Bestand und Kurs vom Jahresende gemessen, ab dem laufenden Jahr am heutigen Wert.
- Gebühren zählen nur für die Steuer auf Verkäufe. Abgespaltene Aktien haben den Kaufpreis 0 und zählen bei der ursprünglichen Aktie.

## Ändern und veröffentlichen

1. Ändern, dann `node --test` laufen lassen.
2. `node version.mjs 1.7` setzt die Versionsnummer an allen Stellen. Ohne neue Nummer bekommen installierte Apps die Änderung nicht.
3. Braucht die App neue Felder aus Airtable, `FORM` in `js/airtable.js` hochzählen, dann lädt sie nach dem Update neu.
4. Neue Dateien in `index.html` und in der Liste in `sw.js` eintragen. Der Test prüft das.

In dieses Repository gehören keine Aktiennamen, Stückzahlen oder Schlüssel. Testdaten sind erfunden.
