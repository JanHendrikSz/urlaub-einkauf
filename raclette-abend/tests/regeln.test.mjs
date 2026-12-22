// Prüft firestore.rules gegen den Firebase-Emulator.
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import * as fs from 'firebase/firestore';

fs.setLogLevel('silent');
const open = name => {
  const a = initializeApp({ apiKey: 'x', projectId: 'demo-raclette' }, name);
  const db = fs.getFirestore(a);
  fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { a, db };
};
const { a, db } = open('mit');
const fremd = open('ohne').db;
const auth = getAuth(a);
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
await signInAnonymously(auth);

let bad = 0;
async function check(name, allowed, fn) {
  let got = true;
  try { await fn(); } catch (e) { if (e.code !== 'permission-denied') throw e; got = false; }
  if (got !== allowed) bad++;
  console.log(got === allowed ? 'ok    ' : 'FEHLER', name);
}
const E = { cat: 'kaese', text: 'Gouda', who: 'p1', done: false, likes: [], t: 1 };
const P = { name: 'Anna', t: 1 };
const e = fs.doc(db, 'eintraege', 'r1'), p = fs.doc(db, 'leute', 'r1');
const neu = body => () => fs.setDoc(fs.doc(fs.collection(db, 'eintraege')), body);

await check('ohne Anmeldung lesen', false, () => fs.getDocs(fs.collection(fremd, 'leute')));
await check('ohne Anmeldung schreiben', false, () => fs.setDoc(fs.doc(fremd, 'leute', 'x'), P));
await check('Person anlegen', true, () => fs.setDoc(p, P));
await check('Person ohne Namen', false, () => fs.setDoc(fs.doc(db, 'leute', 'r2'), { name: '', t: 1 }));
await check('Person mit 41 Zeichen', false, () => fs.setDoc(fs.doc(db, 'leute', 'r2'), { name: 'x'.repeat(41), t: 1 }));
await check('Person mit Zusatzfeld', false, () => fs.setDoc(fs.doc(db, 'leute', 'r2'), { ...P, x: 1 }));
await check('Eintrag anlegen', true, () => fs.setDoc(e, E));
for (const cat of ['kaese', 'fleisch', 'gemuese', 'beilagen', 'saucen', 'getraenke', 'dessert', 'weiteres'])
  await check('Spalte ' + cat, true, neu({ ...E, cat }));
for (const [name, x] of Object.entries({
  'fremde Spalte': { cat: 'snacks' }, 'Text leer': { text: '' }, 'Text 201 Zeichen': { text: 'x'.repeat(201) },
  'done kein Ja/Nein': { done: 'ja' }, 't keine Zahl': { t: 'x' }, 'who keine Zeichenkette': { who: 5 },
  'who zu lang': { who: 'x'.repeat(41) }, 'likes keine Liste': { likes: 'x' }, '51 Likes': { likes: Array.from({ length: 51 }, (_, i) => 'p' + i) },
  'Zusatzfeld': { x: 1 },
})) await check('Eintrag: ' + name, false, neu({ ...E, ...x }));
const { done, ...ohneDone } = E;
await check('Eintrag: Feld fehlt', false, neu(ohneDone));
await check('liken', true, () => fs.updateDoc(e, { likes: fs.arrayUnion('p2') }));
await check('abhaken', true, () => fs.updateDoc(e, { done: true }));
await check('Text ändern', true, () => fs.updateDoc(e, { text: 'Emmentaler' }));
await check('Text leeren', false, () => fs.updateDoc(e, { text: '' }));
await check('Urheber ändern', false, () => fs.updateDoc(e, { who: 'p9' }));
await check('Eintrag löschen', true, () => fs.deleteDoc(e));
await check('Person löschen', true, () => fs.deleteDoc(p));
await check('andere Sammlung', false, () => fs.setDoc(fs.doc(db, 'sonstwas', 'x'), { a: 1 }));
console.log(bad ? `${bad} Regel-Fehler` : 'Alle Regeln ok');
process.exit(bad ? 1 : 0);
