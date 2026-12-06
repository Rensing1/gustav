# Sichtbereich beim Schreiben im KI-Dialog

Als Schüler möchte ich auf dem iPad die Frage lesen, während ich meine Antwort tippe.

- Gegeben sind drei Zeilen Frage und Antwort. Wenn sich die Tastatur öffnet, bleiben beide im Hoch- und Querformat mit je drei Zeilen sichtbar.
- Gegeben ist ein längerer Verlauf. Wenn ich zurückscrolle und weiterschreibe, bleibt die Leseposition erhalten. Ich kann die Antwort senden.
- Gegeben ist eine Abschlussfrage. Wenn ich das Gerät drehe und die Tastatur schließe, bleibt die Eingabe bis zur Abgabe erhalten.

Die Dialog-Spec dialog-task-viewport prüft den authentifizierten Ablauf. Die bestehende Spec learner-editor-viewport sichert den Markdown-Editor ab. Beide nutzen dieselbe Tastatursimulation. Zuerst den Dialogtest rot ausführen, anschließend Sichtbereichsmessung extrahieren, Dialoglayout anpassen und beide Feature-Gates ausführen. API und Datenmodell benötigen keine Änderung.
