# Übergabe: Gemeinsame Einkaufsliste → neue Version „Raclette-Abend mit Freunden“

Dieses Dokument richtet sich an das Modell, das in einem neuen Chat weiterarbeitet.
Lies es ganz, bevor du etwas änderst.

---

## 1. Deine Aufgabe in einem Satz

Baue aus der bestehenden Urlaubs-Einkaufsliste eine **Raclette-Version** und verbessere dabei
**Arbeitsweise, Code und Qualität**. Behebe **alle Fehler**, die du findest. Abschnitt 6 listet die
bekannten Fehler, prüfe trotzdem selbst.

**Der einzige inhaltliche Unterschied:** Es geht nicht mehr um einen Urlaub in Österreich mit
Einkauf in Deutschland, sondern um einen **Raclette-Abend mit Freunden**. Das Grundprinzip bleibt.

---

## 2. Wer der Nutzer ist und wie er arbeiten will (wichtig!)

- Spricht **Deutsch**. Antworte immer auf Deutsch, in einfacher Sprache und ohne Fachjargon.
- **Kein Programmierer.** Er braucht Schritt-für-Schritt-Anleitungen mit den **genauen deutschen
  Knopf-Beschriftungen** der Firebase-Konsole. GitHub ist auf Englisch, dort die englischen Begriffe.
  Gib **einen Schritt nach dem anderen** und warte auf seine Rückmeldung. Er schickt gern Screenshots.
- **Er will es einfach.** Die erste Version (6 Reiter: Essensplan, Kosten, Allergietabelle,
  Favoriten …) war ihm **zu kompliziert** und wurde verworfen. Baue keine Funktionen, um die er nicht
  gebeten hat. Neue Ideen schlägst du vor und fragst nach, statt sie einzubauen.
- Er will **alles auf einen Blick auf einer Seite**, und zwar:
  1. oben die **Personen** eintragen („Wer kommt?“),
  2. jede Person wählt **sich selbst** aus und trägt ihre Wünsche ein,
  3. **alle können alles liken** und man sieht, **wer** was geliked hat.
- Er wollte **keinen** „Liste kopieren“-Knopf für den Gruppenchat. Die Seite selbst ist der Ort.
- Er hostet **außerhalb von Claude**: **GitHub Pages + Firebase**, beides kostenlos.
  Seine Freunde sollen **kein Konto** brauchen.

---

## 3. Was es heute gibt (Ist-Zustand)

| Was | Wo |
|---|---|
| Live-Seite (Urlaub) | https://janhendriksz.github.io/urlaub-einkauf/ |
| GitHub-Repository | `JanHendrikSz/urlaub-einkauf` (public), eine Datei `index.html` auf `main` |
| Firebase-Projekt | `urlaub-einkauf` (Firestore, Standort europe-west3, Anonyme Anmeldung aktiviert) |
| Alte Claude-Artifact-Version | wird nicht mehr genutzt, nicht weiterentwickeln |

### Technik der `index.html`

- **Eine einzige HTML-Datei**, ohne Build-Schritt. CSS und JS sind inline, das JS ist ein `<script type="module">`.
- Schriften: Google Fonts (Barlow, Barlow Condensed). Design: rot-weiß-rotes Kopfband
  (österreichische Wanderweg-Markierung). **Für Raclette braucht es ein neues Thema**, siehe Abschnitt 5.
- Firebase JS SDK **13.3.0**, per dynamischem `import()` von `https://www.gstatic.com/firebasejs/13.3.0/…`.
- Ablauf: `initializeApp` → `signInAnonymously` → zwei `onSnapshot`-Listener.
- Klappt Firebase nicht, fällt die Seite auf **localStorage** zurück und zeigt einen grauen Hinweis.
- Die `firebaseConfig` steht oben im Script. Diese Werte sind **nicht geheim**, der Schutz läuft über die Firestore-Regeln.

### Datenmodell (Firestore)

- `leute/{id}` → `{ name: string (≤40), t: number }`
- `eintraege/{id}` → `{ cat: 'fruehstueck'|'gerichte'|'snacks'|'getraenke', text: string (≤200),
  who: personId, done: bool, likes: personId[] (≤50), t: number }`
- „Wer bin ich“ wird **pro Gerät** in localStorage gespeichert (`urlaubs-einkauf-einfach-me`).
  Es gibt keine echte Identität, jede Person kann jeden Namen antippen. Das ist so gewollt,
  denn es soll ohne Konto gehen.

### Aktuelle Firestore-Regeln (in der Firebase-Konsole veröffentlicht)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /leute/{id} {
      allow read: if request.auth != null;
      allow delete: if request.auth != null;
      allow create, update: if request.auth != null
        && request.resource.data.keys().hasOnly(['name', 't'])
        && request.resource.data.name is string
        && request.resource.data.name.size() <= 40;
    }
    match /eintraege/{id} {
      allow read: if request.auth != null;
      allow delete: if request.auth != null;
      allow create, update: if request.auth != null
        && request.resource.data.keys().hasOnly(['cat', 'text', 'who', 'done', 'likes', 't'])
        && request.resource.data.cat in ['fruehstueck', 'gerichte', 'snacks', 'getraenke']
        && request.resource.data.text is string
        && request.resource.data.text.size() <= 200
        && request.resource.data.likes is list
        && request.resource.data.likes.size() <= 50;
    }
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

**Wichtig:** Neue Kategorien oder Felder brauchen **angepasste Regeln**. Sonst lehnt Firebase die
Einträge mit `permission-denied` ab. Der Nutzer muss die Regeln selbst in der Konsole einfügen
(Firestore Database → Regeln → Veröffentlichen), außer du hast nachweislich Zugriff über ein
Firebase-Plugin oder die CLI.

---

## 4. Was für Raclette zu klären ist (den Nutzer fragen, nicht raten)

Stelle diese Fragen **kurz und gebündelt**, mit einer Empfehlung pro Frage:

1. **Kategorien.** Vorschlag: *Käse*, *Fleisch & Fisch*, *Gemüse & Veggie*,
   *Beilagen* (Kartoffeln, Baguette, Gürkchen, Perlzwiebeln), *Saucen & Gewürze*, *Getränke*,
   *Dessert*. Lieber 4–6 als zu viele, denn er will es einfach.
2. **„Wer bringt was mit?“** Beim Raclette mit Freunden bringt oft jede Person etwas mit.
   Soll man bei einem Eintrag „Bringe ich mit“ anklicken können, statt nur abzuhaken?
   Erst fragen, nicht einfach einbauen.
3. **Wo hosten?** Empfehlung: **neues GitHub-Repository** (z. B. `raclette-abend`) und ein
   **neues Firebase-Projekt**, damit sich Urlaubs- und Raclette-Daten nicht mischen.
   Alternative: gleiches Firebase-Projekt mit neuen Collection-Namen (`raclette_leute`, `raclette_eintraege`)
   und erweiterten Regeln. Die Urlaubsseite muss weiter funktionieren!
4. **Datum/Ort des Abends** im Kopf anzeigen? Nur ein Textfeld, optional.

---

## 5. Design-Vorgaben für die Raclette-Version

- Gleiche Struktur: Kopfband mit Titel und Personen-Chips, darunter Spalten mit Eingabefeld und Liste.
- Neues Thema aus der Welt des Raclette: warme **Käse-Gelb/Orange-Töne**, dunkles Pfännchen-Anthrazit
  als Kontrast, eventuell eine kleine gezeichnete Pfännchen-Grafik oder geschmolzener Käse als Kopf-Motiv (SVG).
  **Kein** Rot-Weiß-Rot und keine Wanderweg-Markierung mehr.
- Muss in **Hell- und Dunkelmodus** gut lesbar sein (`light-dark()` ist schon im Code).
- Mobil zuerst: Die Freunde öffnen den Link auf dem Handy. Keine horizontale Scrollleiste bei 360 px,
  Touch-Ziele ≥ 44 px, Eingabefelder 16 px (sonst zoomt iOS).
- Texte auf Deutsch. Den `<title>` und `<meta name="description">` an Raclette anpassen.

---

## 6. Bekannte Fehler und Schwächen (alle beheben)

Die Fehler sind nach Wichtigkeit sortiert. Prüfe den Code danach selbst auf weitere Fehler.

1. **Likes gehen verloren, wenn zwei Leute gleichzeitig liken.**
   `put({...o, likes:[...]})` schreibt das ganze Dokument neu (Last-writer-wins).
   → Mit `updateDoc` und `arrayUnion(me)`/`arrayRemove(me)` nur das Feld ändern.
2. **Abhaken überschreibt gleichzeitige Likes und umgekehrt.** Auch `done` wird per `setDoc` des
   ganzen Objekts geschrieben. → `updateDoc(ref, {done})`.
3. **Sicherheit:** Jeder, der die Seite oder nur den API-Key kennt, kann sich anonym anmelden und
   **alles löschen oder zuspammen**. Die Regeln prüfen die Typen von `who`, `done` und `t` nicht.
   → Typen in den Regeln prüfen (`done is bool`, `t is number`, `who is string`, Längen begrenzen).
   Optional **Firebase App Check** (reCAPTCHA) vorschlagen. Das kostet nichts, ist aber ein Zusatzschritt
   für den Nutzer, also erst fragen.
4. **Person versehentlich gelöscht:** Das „×“ am Namen-Chip löscht sofort, nur 6 s „Rückgängig“.
   Die Einträge dieser Person behalten eine verwaiste `who`-ID, und ihre Likes verschwinden aus der Anzeige.
   → Bestätigung im Seiten-Dialog (kein `confirm()`) oder „×“ erst im Bearbeiten-Modus zeigen.
   Beim Wiederherstellen per „Rückgängig“ wird außerdem „Ich bin …“ nicht wiederhergestellt.
5. **Sortierung und Anzeige zählen Likes unterschiedlich.** Sortiert wird nach `likes.length`,
   inklusive verwaister IDs, angezeigt werden nur aufgelöste Namen. → Einheitlich die aufgelösten zählen.
6. **Fallback-Daten divergieren.** Fällt Firebase einmal aus, landen Einträge nur in localStorage
   und werden **nie** synchronisiert. Später sieht die Person sie nicht mehr, sobald Firebase wieder geht.
   → Im Fallback das Eintragen sperren und klar sagen „Gerade keine Verbindung“, oder die Firestore-Offline-
   Persistenz nutzen (`persistentLocalCache`), die Schreibvorgänge später nachliefert.
7. **Einträge lassen sich nicht bearbeiten**, nur löschen und neu anlegen. Tippfehler sind lästig.
   → Antippen des Textes = inline bearbeiten. Dafür muss die Regel `update` passen.
8. **Re-Render bei jedem Snapshot** baut das Personen-Formular neu. Text und Fokus werden gerettet,
   die **Cursor-Position** aber nicht. → Formular einmal statisch rendern und nur die Chips neu zeichnen.
9. **`fail()` setzt bei einem einzigen `permission-denied` dauerhaft den Nur-Lesen-Modus** (`body.ro`),
   auch wenn nur ein einzelner, zu langer Eintrag abgelehnt wurde. → Fehler pro Aktion melden,
   nicht die ganze Seite sperren.
10. **Kein Hinweis, wenn JavaScript oder der Import von gstatic blockiert ist** (z. B. durch Adblocker).
    → `<noscript>` und eine verständliche Meldung, wenn `import()` scheitert. Die gibt es teilweise schon.
11. Kleinkram: `aria-live` für Toast und Hinweis prüfen. Die Heuristik für alte `who`-Namen
    (Regex `/^[a-z0-9]{10,}$/`) wird in der neuen Version nicht gebraucht, also entfernen.

---

## 7. Wie du arbeiten sollst (verbesserter Workflow)

1. **Erst lesen, dann fragen, dann bauen.** Repo klonen, `index.html` lesen, Abschnitt 4 mit dem
   Nutzer klären. Erst danach Code schreiben.
2. **Code sauberer aufteilen, aber ohne Build-Schritt:** z. B. `index.html`, `style.css`, `app.js`
   und `firestore.rules` **im Repo ablegen**, damit die Regeln versioniert sind und nicht nur in der
   Konsole stehen. GitHub Pages liefert mehrere Dateien problemlos aus.
3. **Lokal testen mit Playwright** (im Cloud-Container vorinstalliert, `require('playwright')`):
   - Szenario: 3 Personen anlegen, in jeder Kategorie eintragen, liken, abhaken, löschen, rückgängig.
   - Breiten 1200 px und 390 px, Hell- und Dunkelmodus, keine Konsolenfehler, `scrollWidth` ≤ Viewport.
   - Ohne Firebase testet man nur den localStorage-Fallback. Für einen echten Test mit **zwei Browsern
     gleichzeitig** (Likes-Race!) besser den **Firebase-Emulator** (`firebase-tools`, über npm) nutzen.
     Die Regeln dort mit `@firebase/rules-unit-testing` prüfen.
4. **Netzwerk:** In der Cloud-Sitzung waren `janhendriksz.github.io` und `www.gstatic.com` **blockiert**.
   Die Live-Seite konnte nicht geprüft werden. Wenn du live testen willst, schlag dem Nutzer vor, diese Hosts
   in den Umgebungseinstellungen freizugeben. Sonst ehrlich sagen, was ungetestet ist.
5. **Nie behaupten, etwas sei getestet, wenn es nur lokal oder ohne Firebase lief.**
6. **Git:** Änderungen müssen auf `main`, damit GitHub Pages sie ausliefert. **Vor jedem Push auf
   `main` den Nutzer fragen.** Commit-Nachrichten kurz, auf Deutsch oder Englisch.
7. **Am Ende** dem Nutzer in 5–8 Zeilen sagen: Was ist neu, welcher Link, was muss er selbst tun
   (z. B. Regeln einfügen) und was ist ungetestet.

---

## 8. Definition von „fertig“

- [ ] Fragen aus Abschnitt 4 mit dem Nutzer geklärt
- [ ] Raclette-Version läuft auf GitHub Pages, und die Urlaubsseite funktioniert unverändert weiter
- [ ] Alle Punkte aus Abschnitt 6 behoben oder begründet zurückgestellt (mit dem Nutzer abgesprochen)
- [ ] `firestore.rules` im Repo und in der Konsole identisch
- [ ] Playwright-Test (Desktop und Handy) ohne Fehler, Regeln mit Emulator getestet (falls möglich)
- [ ] Nutzer hat eine kurze Anleitung bekommen, was er klicken muss, einen Schritt nach dem anderen
