# Changelog

Alle nennenswerten Änderungen an der Web-App. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [SemVer](https://semver.org/lang/de/).

Die Versionsnummer folgt dem Funktionsstand der iOS-App, weil `minApp` in den Inhalten für beide gilt: Web 0.4.0 stellt dasselbe dar wie iOS 0.4.0. Reine Web-Korrekturen erhöhen die Patch-Version. Inhalte haben eigene Versionen und stehen nicht hier.

## [0.8.2] – 2026-11-30

Lesbarkeit wie in der iOS-App (packetloss-app #14): größere Schrift, ruhigere Seiten. Logik, Scheduler, Inhalte und Ziehen und Ablegen sind unverändert.

### Geändert
- Schriftskala wie iOS: 30/22/17/17/15/13 px (Seitentitel, Überschrift, Zeilentitel, Fließtext, Zweitrangiges, Metadaten), Mono je Stufe etwas kleiner, nichts Lesbares unter 13 px. Ausnahme sind Beschriftungen in Zeichnungen mit fester Geometrie (Netzplan, Subnetz-Bits, Paket-Lineal, Git-Graph im Schritt).
- Alle Größen in rem: Die Seite wächst mit der Schriftgröße des Browsers und mit dem Zoom. Bei großer Schrift brechen die Zeilen im Git-Graphen um statt abgeschnitten zu werden, und in Lektionen scrollt die Rückmeldung mit dem Inhalt, statt ihn als fester Fuß zu verdecken. Passen die Tab-Beschriftungen am Handy nicht mehr in eine Zeile, zeigt die Tab-Leiste nur Symbole (Name bleibt für Screenreader und als Tooltip), wie unter Android. Überschriften trennen nicht automatisch; ein Wort, das nicht in die Zeile passt, bricht nur als letzter Ausweg um. Die drei Kennzahlen im Gedächtnis stehen bei großer Schrift untereinander.
- Überschriften in Normalschreibung und Sans statt Mono-Kleinschrift, ohne Linie darunter; mehr Abstand zwischen den Bereichen. Texte im Satzanfang groß („Wiederholung · O-Klassen“ statt „wiederholung · o-klassen“).
- Text mindestens in `--muted` (Kontrast ab 4,5:1 hell und dunkel), `--faint` nur noch für Linien, Punkte und Deaktiviertes.
- Tippflächen mindestens 44 px: Knöpfe, Links, Chips, Auswahl-Pills, Schließen, Pfeile, Tabs.
- **Heute**: Titel und eine Überblickszeile, darunter die Karte „Als Nächstes“ mit einem Hauptknopf (Wiederholen oder Lektion starten), dann „Dein Tag“ als Git-Graph mit kürzerer Metazeile. Ab der vierten offenen Wiederholung eines Pfads fasst eine Zeile den Rest zusammen („4 weitere Wiederholungen“). Die Demo-Zeile mit „Tag vorspulen“ und das Käfer-Menü erscheinen nur im Demo-Modus.
- **Gedächtnis**: drei Kennzahlen (fällig heute, in Wiederholung, sicher gelernt), kleineres Aktivitätsraster, Konzepte je Abschnitt eingeklappt mit Anzahl und fälligen. Eine Zeile zeigt Titel, Fälligkeit und Balken; Erinnerung, Stufe und Übungen erst nach Antippen. Kurve und Erklärung liegen hinter „Wie funktioniert das?“.
- **Rückmeldung nach dem Prüfen**: „Richtig wäre: …“ ohne Mono-Kasten (Mono nur bei Code-Antworten), der Grund für die gewählte Antwort ohne Wiederholung ihres Texts, die Erklärung entfällt, wenn sie nur die richtige Antwort wiederholt.
- Kurse, Abschnitt, Einstellungen, Ergebnisse und alle Schritttypen (auch 0.7/0.8) auf derselben Skala; gelöste Schritte nennen, was gestimmt hat („✓ Richtige Reihenfolge“, „✓ Alle Lücken stimmen“ …).

## [0.8.1] – 2026-11-30

### Hinzugefügt
- Ziehen und Ablegen in den Erkunden-Schritten, mit Finger, Maus und Stift (Pointer-Events), zusätzlich zum Tippen; Tippen, Tastatur und Screenreader bleiben unverändert.
  - `sort`: Eintrag auf eine andere Position ziehen, die anderen rücken.
  - `buckets`: Kachel aus dem Vorrat oder einem Eimer in einen Eimer oder zurück in den Vorrat ziehen.
  - `sequence`: Nachricht aus dem Vorrat oder von einem Platz auf einen Platz ziehen oder zurück in den Vorrat. Auf einen leeren Platz: wie Antippen der nächste freie Platz. Auf einen belegten Platz: die verdrängte Nachricht geht dorthin, woher die gezogene kam (anderer Platz = tauschen, Vorrat = zurück in den Vorrat). Feste Nachrichten nehmen nichts an.
  - `fill`: Baustein in eine Lücke ziehen (überschreibt, Bausteine bleiben mehrfach nutzbar).
  - `match`: rechtes Element auf ein linkes ziehen bildet das Paar; bestehende Paare der beiden werden gelöst.
- Ziehen beginnt ab 8 px Bewegung, ohne Halten; ein kurzes Tippen bleibt Tippen. Ziehbare Elemente scrollen beim Wischen nicht, außerhalb davon scrollt die Seite wie gewohnt. Das gezogene Element folgt dem Zeiger mit Schatten, mögliche Ziele sind gestrichelt umrandet, das Ziel darunter kräftig. Loslassen außerhalb eines Ziels oder Esc legt nichts ab. Keine Animation beim Ablegen.
- Gesperrte Elemente (richtig geprüft, feste Nachrichten, gelöster Schritt) sind nicht ziehbar. Fehlerzähler, Prüfen und „Lösung zeigen“ wie bisher.

### Geändert
- `sort` nutzte bisher HTML5-Drag-and-drop, das auf Touch-Geräten nicht funktionierte; jetzt derselbe Mechanismus wie in den anderen Schritten.
- Bedienhinweise über diesen Schritten nennen das Ziehen und sind 13 px groß.

## [0.8.0] – 2026-11-30

Vier weitere Erkunden-Schritte. Inhalte, die sie nutzen, setzen `minApp: "0.8.0"`; ältere Apps überspringen sie.

### Hinzugefügt
- `buckets` (Kategorien): Kacheln aus dem Vorrat in 2–4 Kategorien sortieren. Kachel antippen wählt sie, dann die Kategorie antippen; einsortierte antippen nimmt sie zurück. „Prüfen“ (erst, wenn alles einsortiert ist) lässt richtige mit ✓ gesperrt liegen und schickt falsche mit ✗ und Begründung zurück in den Vorrat. Bei 3–4 Kategorien stehen sie auf schmalen Bildschirmen untereinander. Tastatur: 1–9 wählt Kachel n, danach legt 1–4 sie in Kategorie n.
- `terminal` (Terminal): ein Problem Befehl für Befehl untersuchen. Dunkles Terminalfeld (auch im hellen Modus) mit Verlauf der richtigen Befehle, ihrer Ausgabe und Kommentaren (`#`); darunter Aufgabe und Befehle zur Wahl. Ein falscher Befehl zeigt seine Ausgabe mit ✗ und Begründung und wird ausgegraut. Tastatur: 1–4 führt Befehl n aus.
- `packet` (Paket zerlegen): Kopf eines Pakets als Raster (Felder proportional zur Breite, schmale mit Kürzel, voller Name als Tooltip und für Screenreader, optional Bit-Lineal). Fragen nacheinander, Feld antippen: richtig bleibt ✓ markiert, falsch zeigt ✗ und „Das ist …“ mit Notiz. Mit `hide` erscheinen die Feldnamen erst nach richtiger Antwort. Nach dem Lösen zeigt Antippen die Details eines Felds. Tastatur: Tab und Enter.
- `sim` (Simulation): Regler mit Rasten und −/+, je Stellung Messwerte (deutsch formatiert) mit Balken; die Balken bewegen sich kurz animiert, bei „Bewegung reduzieren“ ohne Animation. Frage entweder mit Antworten zur Wahl oder „Regler auf die richtige Stelle stellen und prüfen“. Der Regler bleibt nach dem Lösen bedienbar. Tastatur: ←/→ bewegt den Regler, 1–4 wählt eine Antwort.
- „Lösung zeigen“ nach 2 falschen Versuchen wie bei den Schritten ab 0.7.0; bei `terminal` und `packet` je Befehl bzw. Frage (führt den richtigen Befehl aus bzw. markiert das Feld).
- Alle vier werden nicht bewertet, Weiter erst nach dem Lösen, ab Fortgeschritten fallen sie beim Überspringen weg. Schritte, die die App nicht darstellen kann (etwa kein oder zwei richtige Befehle, Feld passt nicht ins Raster, Zustände passen nicht zum Regler), überspringt sie.
- Rundgang: Kategorien, Terminal, Paket zerlegen und Simulation nach Schätzen.
- Beispielpaket: neue Lektion „Netz untersuchen“ mit je einem Schritt der vier Typen (`minApp` 0.8.0).

## [0.7.0] – 2026-11-30

Sechs neue Erkunden-Schritte. Inhalte, die sie nutzen, setzen `minApp: "0.7.0"`; ältere Apps überspringen sie.

### Hinzugefügt
- `fill` (Code-Lücke): Lücken im Code mit Bausteinen füllen. Die erste leere Lücke ist gewählt, ein Baustein füllt sie und die Auswahl springt weiter; gefüllte Lücke antippen wählt sie, nochmal antippen leert sie. Bausteine sind mehrfach verwendbar. „Prüfen“ markiert richtige Lücken (✓, bleiben stehen) und leert falsche (✗) mit ihrem Hinweis. Tastatur: 1–9 setzt Baustein n ein, ←/→ wechselt die Lücke, Rücktaste leert sie.
- `bugline` (Fehler finden): die fehlerhafte Zeile antippen und prüfen. Falsch: Zeile ✗ und Hinweis aus `notes` oder „Diese Zeile ist in Ordnung.“; richtig: Zeile ✓, darunter „So stimmt es:“ mit `fix`. Tastatur: ↑/↓ wählt die Zeile.
- `stepper` (Schritt für Schritt): Code Zeile für Zeile mit Variablentabelle (geänderte Werte hervorgehoben), optional Aufrufstapel und Kommentar. Frames mit Frage zeigen „?“ und Werte zur Auswahl; „Nächster Schritt“ erst nach der richtigen Wahl. „Zurück“ blättert, beantwortete Werte bleiben. Tastatur: 1–4 wählt, ←/→ blättert.
- `gitgraph` (Git-Graph): Commits auf Spuren, Branch-Etiketten, „HEAD →“. Mit Optionen eine Vorhersage (Ergebnis-Karten, falsche mit Begründung), ohne Optionen „Ausführen“ von vorher nach nachher. Tastatur: 1–4 wählt ein Ergebnis.
- `sequence` (Ablaufdiagramm): Nachrichten zwischen Akteuren in die richtige Reihenfolge legen. Antippen legt auf den nächsten freien Platz, gelegte antippen nimmt zurück. „Prüfen“ schickt ab der ersten falschen Stelle alles zurück („Bis Nachricht n stimmt es.“). Tastatur: 1–9 legt, Rücktaste nimmt die letzte zurück.
- `estimate` (Schätzen): Regler (linear oder logarithmisch, rastet auf `step` bzw. zwei gültige Ziffern) mit −/+ und Toleranzfenster; „Zu hoch“ / „Zu niedrig“, richtig mit „Genau: …“. Tastatur: ←/→ ein Rastschritt.
- „Lösung zeigen“: Nach 2 falschen Versuchen in einem dieser Schritte (stepper: im selben Frame) erscheint ein zweiter Knopf, der die Lösung einsetzt und die Erklärung zeigt. Enter löst ihn nie aus.
- Alle sechs werden nicht bewertet, Weiter erst nach dem Lösen, ab Fortgeschritten fallen sie beim Überspringen weg. Schritte, die die App nicht darstellen kann (etwa Lücke ohne Antwort, Zeile außerhalb des Codes, unbekannter Akteur), überspringt sie.
- Demo-Modus: Einstellungen → „Schritttypen ansehen“ startet einen Rundgang mit je einem echten Beispiel pro Schritttyp (Einstufungsfrage, Namenskarten, Karten suchen, Verdoppeln, Vorhersage, Netzplan, Paketweg, Reihenfolge, Zuordnen, Subnetz-Rechner, Code-Lücke, Fehler finden, Schritt für Schritt, Git-Graph, Ablaufdiagramm, Schätzen, Abfrage), einzeln oder alle nacheinander. Jeder Schritt lässt sich überspringen; Antworten ändern den Lernstand nicht.
- Beispielpaket: neue Lektion „Code und Abläufe“ mit je einem Schritt der sechs Typen (`minApp` 0.7.0).

## [0.6.0] – 2026-11-30

### Geändert
- Einstufungsfragen am Anfang einer Lektion mischen ihre Antworten wie jede andere Frage. Vorher stand die richtige Antwort meist oben, und wer immer die erste tippte, konnte ab Fortgeschritten das Entdecken überspringen.

### Hinzugefügt
- Bild `node` (neutraler Knoten) für Graphen und Aufrufbäume in Netzplänen (`topology`, `trace`); Kantengewichte stehen in `links[].label`. Ältere Apps zeigen dort „?“.

## [0.5.0] – 2026-11-29

Vier neue Erkunden-Schritte. Inhalte, die sie nutzen, setzen `minApp: "0.5.0"`; ältere Apps überspringen sie.

### Hinzugefügt
- `sort`: Einträge in die richtige Reihenfolge bringen. Antippen und mit ↑/↓ verschieben, mit der Maus ziehen oder per Tastatur (↑/↓ auf dem gewählten Eintrag). Die App mischt nie schon richtig. „Prüfen“ markiert richtige und falsche Stellen.
- `match`: links wählen, rechts zuordnen. Paare bekommen Farbe und Nummer, erneutes Antippen löst sie. „Prüfen“ (wenn alle gepaart sind) markiert falsche Paare und löst sie.
- `subnet`: Subnetz-Rechner mit Regler und +/- (←/→ auf der Tastatur): Schreibweise, Maske, 32 Bits als Balken, Netz- und Broadcast-Adresse, erste und letzte Geräteadresse, nutzbare Adressen. Optional mit Frage nach dem passenden Präfix („Noch nicht: n nutzbare Adressen“).
- `trace`: einem Paket durch den Netzplan folgen. Aktuelles Gerät und Verbindung hervorgehoben, Paket-Punkt springt mit, Text im Info-Panel, „Nächster Schritt“ (Enter). Hops mit Frage verlangen vorher das richtige Gerät.
- Alle vier werden nicht bewertet, Weiter erst nach dem Lösen, beliebig viele Versuche. Ab Fortgeschritten fallen sie wie `name` und `topology` beim Überspringen weg. Schritte, die die App nicht darstellen kann (etwa ungültige Adresse, unbekanntes Gerät), überspringt sie.
- Beispielpaket wie in der App: die Lektion „Ein kleines Netz“ zeigt je einen Schritt jedes Typs (`minApp` 0.5.0).

### Geändert
- Enter auf einem Knopf, der gerade gesperrt wurde (etwa ein angetipptes Gerät), löst wieder den Hauptknopf unten aus.

## [0.4.2] – 2026-11-29

Web-Patch: Tagesbudget statt Tagessperre. `minApp` 0.4.0 wird weiter erfüllt.

### Geändert
- „Eine Lektion pro Abschnitt und Tag“ entfällt. Lektionen sind nicht mehr bis morgen gesperrt; zu bleiben nur Lektionen ohne Inhalt.
- Stattdessen ein Tagesbudget für neue Atome (Standard 12, wählbar 6, 12, 20, 30 unter Einstellungen → Lernen, pro Browser gespeichert). Neu heute zählt Atome, deren erstes `grade`-Ereignis auf heute fällt; Einstufung (`known`) zählt nicht.
- Überschreitet eine ungelernte Lektion das Budget, erscheint der Hinweis „Für heute hast du genug Neues“ mit „Trotzdem weiter“, „Wiederholen“ (wenn fällig) und „Später“. Gelernte Lektionen üben ohne Hinweis.
- Heute: die nächste Lektion ist immer antippbar, über dem Budget mit der Notiz „tagesbudget erreicht“ statt „ab morgen frei“. Anzeige „neu heute n/budget“ (Handy in der Fußzeile, Desktop in der Seitenspalte).

### Hinzugefügt
- Demo-Modus (Einstellungen → Lernen): unbegrenzt neue Lektionen, zum Ausprobieren und Vorführen. Kein Hinweis, keine Notiz; sonst unverändert.

## [0.4.1] – 2026-11-29

Web-Patch: Desktop-Layout. Inhalte und Regeln unverändert, `minApp` 0.4.0 wird weiter erfüllt.

### Geändert
- Ab 900 px Breite feste Seitenleiste links (Wortmarke, Tabs mit Symbolen, Streak, Tagesziel, Debug) statt Tabbar unten. Darunter bleibt die Handy-Ansicht wie bisher.
- Inhalt bis ca. 1180 px breit und mehrspaltig: Heute mit Seitenspalte (Tagesziel, Woche, nächste Wiederholungen), Kurse mit Lernpfad-Kacheln im Raster (2–3 Spalten) und Details neben der Abschnitts- bzw. Lektionsliste, Gedächtnis mit Aktivität und Vergessenskurve nebeneinander, Einstellungen zweispaltig.
- Session als zentrierte Lernfläche (ca. 780 px); der Netzplan wird größer und zeigt das Info-Panel daneben.
- Hover-Zustände und Zeiger für alles Klickbare, sichtbare Fokusrahmen.
- „Entdecken überspringen“ gibt es nur noch ab Fortgeschritten. In Basic-Abschnitten bieten weder die richtig beantwortete Einstufungsfrage noch das Angebot aus der Kurs-Einstufung „Überspringen“ bzw. „Zu den Abfragen“ an; es gibt nur „Weiter“, und alle Schritte laufen.

### Hinzugefügt
- Tastatur in der Session: 1–9 wählt eine Antwort (Ziffern an den Optionen), Enter prüft bzw. geht weiter, Esc verlässt die Session.
- Rückfrage beim Verlassen einer laufenden Session (Esc, Schließen, Browser-Zurück); am Ende ohne Rückfrage.
- Browser-Verlauf: Tab, Lernpfad, Abschnitt und Session stehen im Hash (`#/kurse/pfad/<id>/abschnitt/<id>`), Zurück und Vor navigieren innerhalb der App, Links lassen sich direkt öffnen.

## [0.4.0] – 2026-11-29

Erste Webversion, Port der iOS-App 0.4.0.

### Hinzugefügt
- Tabs Heute (Git-Graph), Kurse (Lernpfade, Abschnitte, Lektions-Schiene), Gedächtnis (Aktivität, Vergessenskurve, Stufen) und Einstellungen.
- Sessions mit allen Schritttypen: Einstufungsfrage, Angebot aus der Kurs-Einstufung, Karten suchen (gemischt und sortiert), Verdoppeln, Benennen, Netzplan, Vorhersage, Abfrage (Auswahl und Lückensatz), Kurs-Einstufung.
- Scheduler und Regeln wie in iOS: R = 0,9^(t/S), nur der erste Versuch zählt, Wiederholung in anderer Variante, eine Lektion pro Tag, Streak und Tagesziel.
- Inhalte im Format 2 aus mehreren Quellen mit Add-ons, Problemprüfung und `minApp`.
- Lernstand als Event-Log im Browser, Export und Import als JSON-Datei.
- Debug: Tag vorspulen, Zurücksetzen.
- Hell und dunkel nach System, IBM Plex, Tabbar unten auf dem Handy, zentrierte Spalte auf dem Desktop.
- `tools/sync-content.sh` für private Quellen, `tools/deploy-homeserver.sh` für den Homeserver (nginx im Docker-Container hinter Caddy).
- CI: Typecheck, Tests und Build mit dem Beispielpaket.

### Anders als in iOS
- Start ohne Beispieldaten: 0 XP, kein Streak, keine fertigen Abschnitte.
- Kein Inhalts-Download und kein iCloud-Sync.
