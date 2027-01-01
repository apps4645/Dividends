# Dividenden-App

Web-App für einen persönlichen Dividendenkalender. Alle Daten liegen in einer privaten Airtable-Base, hier liegt nur der Programmcode. Reines HTML, CSS und JavaScript, ohne Baukasten und ohne Übersetzungsschritt.

## Aufbau

| Datei                                 | Aufgabe                                                           |
| ------------------------------------- | ----------------------------------------------------------------- |
| `js/daten.js`                         | Zustand, Zahlenformate, Einlesen der Airtable-Tabellen            |
| `js/rechnen.js`                       | Bestand, Termine, Steuern. Zeichnet nichts                        |
| `js/vergleich.js`                     | Depot gegen Index, geld- und zeitgewichtet, versteuert. Basiszins |
| `js/methoden.js`                      | Vergleich zeichnen, Methoden erklären, Rechenbeispiel             |
| `js/ansichten.js`, `js/auswertung.js` | gemeinsame Bausteine, Analyse, Ausblick, Depotauswertung          |
| `js/aktie.js`                         | Seite einer Aktie                                                 |
| `js/sperre.js`                        | Gerätesperre mit Fingerabdruck, Gesicht oder PIN, wird zuerst geladen |
| `js/geraet.js`                        | Ansicht für Handy, Tablet und Desktop, Spalten, Vollbild          |
| `js/bericht.js` | Aktienanalyse hinter dem A-Knopf, Text aus dem Feld „Analyse“ |
| `js/mosaik.js`                        | Farben, Kacheln, Übersicht, Kalender, Depot                       |
| `js/detail.js`, `js/detail-depot.js`  | Detailfenster und Firmenprofil, je Fenster eine Funktion          |
| `js/planen.js`                        | Umschichten ausprobieren, rechnet mit gedachten Transaktionen     |
| `js/szenarien.js`                     | Pläne aus dem Umschichten unter einem Namen speichern und öffnen  |
| `js/investiert.js`                    | Dashboard Investiert: Käufe minus Verkäufe und woher das Geld kam |
| `js/stand.js`                         | Dashboard Depotstand: Anfang und Ende jedes Jahres, Pfeile dazwischen |
| `js/einzeln.js`                       | Ansicht mit je einer Aktie, rechnet nur beim Zeichnen um          |
| `js/dashboards.js`                    | Reiter Dashboards, alle übrigen                                   |
| `js/news.js`                          | Schlagzeilen in Übersicht, Aktie und eigener Ansicht              |
| `js/suche.js`                         | Neue Aktien: Suchbegriffe und gefundene Aktien ohne Kauf          |
| `js/airtable.js`                      | Speichern auf dem Gerät, Abgleich mit Airtable samt Warteschlange |
| `js/dialoge.js`, `js/version.js`      | Kauf eintragen, Einstellungen, App-Aktualisierung                 |
| `js/start.js`                         | Klicks und Programmstart, wird zuletzt geladen                    |
| `css/`                                | `basis.css` für alles, `mosaik.css` für Kacheln und Kalender, `bericht.css` für die Analyse, `breit.css` für Tablet und Desktop      |
| `sw.js`                               | hält die App auf dem Gerät bereit                                 |
| `kurse.mjs`, `news.mjs`               | tägliche Läufe bei GitHub, `hilfe.mjs` enthält das Gemeinsame     |

Die Skripte teilen sich einen gemeinsamen Bereich und werden in der Reihenfolge aus `index.html` geladen.

## Rechenregeln

- Renditen zählen nur Dividenden, die wirklich angefallen sind. Unterjährige Käufe zählen ab dem Kauftag.
- Frühere Jahre werden am Bestand und Kurs vom Jahresende gemessen, ab dem laufenden Jahr am heutigen Wert.
- Die Dividendenrendite eines Jahres rechnet mit dem Bestand im Jahresschnitt: Was im Jahr gekauft oder verkauft wurde, zählt nur für seine Tage im Depot. So passen Dividenden und Depotwert zusammen.
- „Ein Jahr“ enthält auch Aktien, die in den letzten zwölf Monaten verkauft wurden, bis zum Verkauf. Fehlt ihnen der Vorjahreskurs, schätzt die App ihn aus Jahresendkursen und eigenen Kauf- und Verkaufskursen und sagt das dazu.
- Verkaufte Aktien behalten in Airtable ihr `Symbol` mindestens zwölf Monate. Dann holt der Lauf ihren Vorjahreskurs weiter, und „Ein Jahr“ muss ihn nicht schätzen.
- Die zeitgewichtete Rendite bewertet das Depot an jedem Kauftag, Verkaufstag, Ex-Tag und Jahresende mit den Schlusskursen aus dem Feld `Tageskurse`, umgerechnet mit dem Wechselkurs des Tages. Käufe und Verkäufe zählen zum echten Preis. Nur wo Tageskurse fehlen, wird geschätzt, und die App nennt diese Aktien.
- `Tageskurse` füllt der abendliche Lauf für alle Aktien mit `Symbol`. Längst verkaufte brauchen nur `Symbol früher`, ihr Verlauf wird einmal geholt. Kurse vor einer Abspaltung bleiben so, wie sie damals waren.
- Gezahlte Dividenden in Dollar oder Pfund rechnet die App mit dem EZB-Kurs vom Werktag vor dem Zahltag um (`EZB-Verlauf` in „Wechselkurse“), plus dem Aufschlag der Bank (`Bankaufschlag`, in Dollar oder Pfund je Euro). Künftige rechnet sie mit dem heutigen Kurs. Steht im Feld `Bankkurs` der Tabelle „Dividenden“ ein Kurs (Dollar oder Pfund je Euro), gilt dieser.
- Gebühren zählen nur für die Steuer auf Verkäufe. Abgespaltene Aktien haben den Kaufpreis 0 und zählen bei der ursprünglichen Aktie.

## Abgleich mit Airtable

- Auf dem Gerät liegen zwei Einträge: `dividenden-v1` mit Eingaben, Einstellungen und Schlüssel und `dividenden-daten` mit den Tabellen aus Airtable. Der große zweite wird nur geschrieben, wenn neue Daten geladen wurden.
- Die Schutzregeln in `index.html` (Content-Security-Policy) erlauben Abfragen nur an diese eine Airtable-Base. Bei einer anderen Base muss die Kennung dort und in `js/daten.js` geändert werden.
- Kurse, Wechselkurse, Indizes und News lädt die App beim ersten Öffnen am Tag, Käufe höchstens alle 30 Minuten.
- Dividenden kommen nur einmal pro Woche neu, weil sie vier der zehn Abfragen eines Tages kosten. „Daten aktualisieren“ in den Einstellungen lädt sofort alles.
- Neue Beträge und Termine trägt eine geplante Aufgabe in Claude jeden Montag in „Dividenden“ ein. „Neue Dividenden suchen“ in den Einstellungen öffnet die Seite, auf der sie sich auch so starten lässt.
- Änderungen warten in einer Schlange, bis Airtable sie bestätigt. Liegt ein Fehler an einem einzelnen Eintrag, hält er die übrigen nicht auf: Wurde seine Zeile in Airtable gelöscht, verwirft die App die Änderung und nennt sie. Lehnt Airtable die Angaben ab, bleibt der Eintrag in der Schlange, wird genannt und höchstens einmal pro Stunde neu versucht.

## Neue Aktien und Vorzeigen

- Suchbegriffe aus der App stehen in der Tabelle „Merkliste“ mit Status `offen`. Gefundene Aktien kommen in „Aktien“ und „Dividenden“, ihre ISIN in die Merkliste, dann ist der Status `gefunden`.
- Eine gesuchte Aktie zählt nirgends im Depot mit. Mit dem ersten Kauf gehört sie zum Depot.
- „Je eine Aktie“ rechnet nur beim Zeichnen um (`gezeigt` in `js/einzeln.js`). Speicher und Airtable behalten die echten Stückzahlen.

## Handy, Tablet und Desktop

- „Auto“ erkennt das Gerät, in den Einstellungen lässt sich die Ansicht fest wählen. Unter 760 Pixeln Breite gilt immer die Handy-Ansicht.
- `einmessen` misst vor jedem Zeichnen das Fenster, `LAGE` enthält das Ergebnis. Das Menü steht auf dem Handy unten, auf dem Tablet oben und auf dem Desktop ab 1.120 Pixeln an der Seite.
- Abschnitte ohne die Klasse `ganz` verteilt `verteilen` auf die Spalten. Bilder fragen ihre Breite mit `bildBreite` ab, damit die Schrift gleich groß bleibt.

## Umschichten nach Prozent

- Ein gedachter Kauf hat entweder eine feste Stückzahl (`s`) oder einen Anteil (`p`). Prozente gelten für das ganze Geld: neues Geld und Verkaufserlöse nach Steuern. `planAufteilen` rechnet sie bei jedem Zeichnen neu in ganze Stücke um.
- Ergeben die Anteile 100 %, füllt der Rest vom Abrunden auf, ohne das Geld zu überschreiten.
- „Prozente ausgleichen“ zieht alle Anteile im gleichen Verhältnis, bis das Geld verteilt ist (`planProzentAusgleich`).

## Szenarien

- `SZ` enthält die gespeicherten Pläne mit Namen, nur auf dem Gerät. `PLAN.sz` merkt sich das geöffnete Szenario. Gespeichert werden die Eingaben, die Ergebnisse rechnet die App immer mit den heutigen Kursen und Dividenden.
- Vor dem Öffnen eines anderen Szenarios warnt die App, wenn der jetzige Plan nicht gespeichert ist.

## Käufe über die Monate

- Gedachte Käufe verteilen sich gleichmäßig auf die Monate ab jetzt bis Jahresende, im Dezember auf das ganze nächste Jahr. `PLAN.mon` enthält nur die mit den Reglern verschobenen Monate in Prozent, `planAnteile` macht daraus immer 100 %.
- `planWirkung` rechnet mit datierten Raten: Jede zählt erst ab dem nächsten Ex-Tag. Gezeigt werden das Kaufjahr und das Jahr danach, zum heutigen Kurs.

## Gedachter Verkauf auf der Aktienseite

- Bei „Netto“ steht unter dem Total Return, was bliebe, wenn heute alle Stücke zum letzten Kurs verkauft würden. `probeVerkauf` rechnet mit derselben Steuer wie echte Verkäufe und das Umschichten: zuerst gekaufte Stücke zuerst, restlicher Pauschbetrag, Verlusttöpfe.
- An den Transaktionen, dem Total Return darüber und an Airtable ändert das nichts.

## Gerätesperre

- Schalter in den Einstellungen unter „App“, Standard ist aus. Er gilt nur auf dem Gerät: Der Eintrag `dividenden-sperre` enthält die Kennung des Schlüssels und geht nie an Airtable.
- Die Sperre nutzt WebAuthn mit der Entsperrung des Geräts, ohne Server. Geöffnet wird nur, wenn das Gerät die Prüfung des Nutzers bestätigt (UV-Flag). Sie verschlüsselt nichts und schützt nur vor neugierigen Blicken.
- Solange `ZU` gilt, zeichnet `zeig` nichts. Beim Start liest die App ihre Daten erst nach dem Entsperren, nach mehr als fünf Minuten im Hintergrund entfernt `sperren` alles Gezeichnete.
- „App zurücksetzen“ löscht nur die Einträge dieser App auf dem Gerät und warnt vor Änderungen, die noch nicht in Airtable stehen.

## Ändern und veröffentlichen

1. Ändern, dann `node --test` laufen lassen.
2. `node version.mjs 1.7` setzt die Versionsnummer an allen Stellen. Ohne neue Nummer bekommen installierte Apps die Änderung nicht.
3. Braucht die App neue Felder aus Airtable, `FORM` in `js/airtable.js` hochzählen, dann lädt sie nach dem Update neu.
4. Neue Dateien in `index.html` und in der Liste in `sw.js` eintragen. Der Test prüft das.

In dieses Repository gehören keine Aktiennamen, Stückzahlen oder Schlüssel. Testdaten sind erfunden.
