# Raclette-Abend: Einkaufsplan

Gemeinsame Einkaufsliste ohne Konto. Läuft auf GitHub Pages, die Daten liegen in Firebase (Firestore).

- `index.html`, `style.css`, `app.js`: die Seite, ohne Build-Schritt
- `firebase-config.js`: Verbindungsdaten aus der Firebase-Konsole (nicht geheim)
- `firestore.rules`: Zugriffsregeln. Nach jeder Änderung auch in der Konsole veröffentlichen
  (Firestore Database → Regeln → Veröffentlichen).
- `tests/`: `npm install`, dann `npm run regeln` und `npm run seite` (braucht Java und Playwright)
