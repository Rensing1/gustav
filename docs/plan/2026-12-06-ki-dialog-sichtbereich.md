# Sichtbereich beim Schreiben im KI-Dialog

Als Schüler möchte ich auf dem iPad die Frage lesen, während ich meine Antwort tippe.

- Gegeben sind drei Zeilen Frage und Antwort. Wenn sich die Tastatur öffnet, bleiben beide im Hoch- und Querformat mit je drei Zeilen sichtbar.
- Gegeben ist ein längerer Verlauf. Wenn ich zurückscrolle und weiterschreibe, bleibt die Leseposition erhalten. Ich kann die Antwort senden.
- Gegeben ist eine Abschlussfrage. Wenn ich das Gerät drehe und die Tastatur schließe, bleibt die Eingabe bis zur Abgabe erhalten.

Die Dialog-Spec dialog-task-viewport prüft den authentifizierten Ablauf. Die bestehende Spec learner-editor-viewport sichert den Markdown-Editor ab. Beide nutzen dieselbe Tastatursimulation. Zuerst den Dialogtest rot ausführen, anschließend Sichtbereichsmessung extrahieren, Dialoglayout anpassen und beide Feature-Gates ausführen. API und Datenmodell benötigen keine Änderung.

## Reparaturplan – 2026-12-06 17:41

Ausgangspunkt ist master bei ae1b363a. Die drei Reviewbefunde betreffen die Darstellung im Kontext Learning. API, Schema und Konfiguration benötigen keine Änderung.

- Schlägt das Senden bei geöffneter Tastatur fehl, soll der Schüler die Fehlermeldung im sichtbaren Antwortbereich lesen und seinen Text weiterbearbeiten können. Die Meldung steht bisher oberhalb des fixierten Bereichs. In der authentifizierten Spec zuerst Textinhalt, Lage und Überdeckung prüfen, dann die vorhandene StatusMessage aus dem Designsystem beim Antwortfeld anzeigen.
- Vergrößert der Schüler die Seite, soll der Dialog erst bei zusätzlichem Platzverlust durch die Tastatur umschalten. Die aktuelle Höhendifferenz zählt den Zoom mit. In derselben Spec beide Fälle simulieren und die Tastaturerkennung im Dialog um den Zoomfaktor korrigieren.
- Liest der Schüler eine frühere Nachricht, soll sie nach einer Änderung der Tastaturhöhe sichtbar bleiben. Die vorhandene Spec tippt lediglich ein Zeichen. Den Größenwechsel nachholen und die Leseposition nach dem Layout prüfen. Die bestehende Scrolllogik nur bei nachgewiesener Regression ändern.
- Abnahme über die Feature-Gates dialog-task-viewport und learner-editor-viewport am freigegebenen lokalen Stack.

## Umsetzungsstand – 2026-12-06 17:59

Alle drei Reviewbefunde sind geschlossen. Chromium und WebKit reproduzierten vor der Änderung sowohl die verdeckte Sendefehlermeldung als auch die falsche Layoutumschaltung bei reinem Zoom. Im aktiven Gespräch erhält die vorhandene StatusMessage jetzt eine eigene Zeile zwischen Verlauf und Antwort. Die Tastaturerkennung rechnet den Zoomfaktor aus der gemessenen Höhenänderung heraus. Die Umsetzung liegt vollständig in der Learning-Oberfläche und nutzt das bestehende Designsystem.

Der zusätzliche Test zur Leseposition bestand bereits mit der vorhandenen Scrolllogik. Er weist jetzt nach, dass sich die Höhe des Verlaufs tatsächlich ändert und eine zurückgescrollte Leseposition erhalten bleibt. Der Sendefehler-Test prüft den vollständigen Entwurf, die Position der Meldung und per Trefferprüfung eine mögliche Überdeckung.

Beide vollständigen Gates bestanden am lokalen Stack: `make verify-feature FEATURE=dialog-task-viewport` und `make verify-feature FEATURE=learner-editor-viewport`. Beide Browserabläufe liefen jeweils in Chromium und WebKit erfolgreich durch. Freigabe für die geprüften Änderungen. Tastatur und Pinch-Zoom wurden über den sichtbaren Browserausschnitt simuliert; ein physisches iPad war nicht Teil der Prüfung.
