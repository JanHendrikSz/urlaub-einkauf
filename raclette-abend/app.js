import * as setup from './firebase-config.js';

const FB = 'https://www.gstatic.com/firebasejs/13.5.1/';
const ME_KEY = 'raclette-abend-me';

// Neue Spalte? Dann den Schlüssel (k) auch in firestore.rules ergänzen und die Regeln neu veröffentlichen.
const CATS = [
  { k: 'kaese', t: 'Käse', ph: 'z. B. Raclettekäse' },
  { k: 'fleisch', t: 'Fleisch & Fisch', ph: 'z. B. Speck, Garnelen' },
  { k: 'gemuese', t: 'Gemüse & Veggie', ph: 'z. B. Paprika, Pilze' },
  { k: 'beilagen', t: 'Beilagen', ph: 'z. B. Kartoffeln' },
  { k: 'saucen', t: 'Saucen & Gewürze', ph: 'z. B. Kräuterquark' },
  { k: 'getraenke', t: 'Getränke', ph: 'z. B. Apfelschorle' },
  { k: 'dessert', t: 'Dessert', ph: 'z. B. Obst, Schokolade' },
  { k: 'weiteres', t: 'Weiteres', ph: 'z. B. Servietten' },
];

let items = [], people = [];
let fs = null, db = null;            // Firestore-Modul und Datenbank, sobald verbunden
let ready = false;                   // true, sobald beide Listen geladen sind
let editing = null;                  // { cat } während ein Text bearbeitet wird
let me = load(ME_KEY);

// ---------- Kleine Helfer ----------
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const personName = id => people.find(p => p.id === id)?.name || '';
const fans = x => people.filter(p => x.likes.includes(p.id)).map(p => p.name);
function load(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch { /* privater Modus */ } }

// ---------- Meldungen ----------
function note(text, retry = false) {
  $('noteMsg').textContent = text;
  $('note').hidden = !text;
  $('noteBtn').hidden = !retry;
}
let toastTimer;
function toast(text, label, action) {
  clearTimeout(toastTimer);
  $('tMsg').textContent = text;
  $('tBtn').textContent = label || '';
  $('tBtn').hidden = !label;
  $('tBtn').onclick = () => { $('toast').hidden = true; action(); };
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 8000);
}
function setReady(on) {
  ready = on;
  document.body.classList.toggle('locked', !on);
}

// ---------- Speichern ----------
// Jede Aktion ändert nur ihr eigenes Feld, damit gleichzeitige Änderungen sich nicht überschreiben.
// Ohne Internet merkt sich Firestore die Änderung und liefert sie später nach.
const ref = (col, id) => fs.doc(db, col, id);
const newId = col => fs.doc(fs.collection(db, col)).id;
function write(promise) {
  promise.catch(e => {
    console.warn('Nicht gespeichert:', e.code || e);
    toast(e.code === 'not-found' ? 'Dieser Eintrag wurde inzwischen gelöscht.'
      : 'Das wurde nicht gespeichert. Bitte versuch es nochmal.');
  });
}
function create(col, { id, ...body }) { write(fs.setDoc(ref(col, id), body)); }
function change(id, fields) { write(fs.updateDoc(ref('eintraege', id), fields)); }
function remove(col, obj) {
  write(fs.deleteDoc(ref(col, obj.id)));
  toast(`„${obj.text || obj.name}“ gelöscht`, 'Rückgängig', () => create(col, obj));
}

// ---------- Anzeige ----------
$('cols').innerHTML = CATS.map(c => `
  <section class="col">
    <h2>${esc(c.t)}<span id="n-${c.k}"></span></h2>
    <form data-cat="${c.k}">
      <input name="t" maxlength="200" placeholder="${esc(c.ph)}" aria-label="${esc(c.t)}: Wunsch eintragen" autocomplete="off" enterkeyhint="done">
      <button class="add" aria-label="${esc(c.t)}: hinzufügen">+</button>
    </form>
    <ul id="l-${c.k}"></ul>
  </section>`).join('');

// Zeichnet nur, was sich geändert hat. So gehen Fokus und laufende Klicks nicht verloren.
function patch(parent, tag, rows) {
  const active = parent.contains(document.activeElement) ? document.activeElement : null;
  const activeAct = active?.dataset.act, activeId = active?.closest('[data-id]')?.dataset.id;
  const old = new Map([...parent.children].map(el => [el.dataset.id, el]));
  for (const [id, el] of old) if (!rows.some(r => r.id === id)) el.remove();
  rows.forEach((r, i) => {
    const el = old.get(r.id) || document.createElement(tag);
    if (el.source !== r.html) { el.innerHTML = r.html; el.source = r.html; }
    if (el.className !== r.cls) el.className = r.cls;
    el.dataset.id = r.id;
    if (parent.children[i] !== el) parent.insertBefore(el, parent.children[i] || null);
  });
  if (activeAct && document.activeElement !== active) {
    [...parent.children].find(el => el.dataset.id === activeId)
      ?.querySelector(`[data-act="${activeAct}"]`)?.focus({ preventScroll: true });
  }
}

function renderPeople() {
  patch($('people'), 'span', people.map(p => ({
    id: p.id,
    cls: p.id === me ? 'pc on' : 'pc',
    html: `<button class="pn" data-act="me" aria-pressed="${p.id === me}">${esc(p.name)}</button>`
      + `<button class="px" data-act="kick" aria-label="${esc(p.name)} entfernen">×</button>`,
  })));
  const name = personName(me);
  $('hint').textContent = name ? `Du bist ${name}. Nicht richtig? Tippe auf deinen Namen.`
    : people.length ? 'Tippe auf deinen Namen. Du trägst dann als diese Person ein und likest.'
      : 'Trag zuerst deinen Namen ein.';
}

function itemHtml(x) {
  const by = personName(x.who), likers = fans(x), mine = !!personName(me) && x.likes.includes(me);
  const info = [by && `von ${esc(by)}`, likers.length && `<span class="lk">♥&nbsp;${likers.map(esc).join(', ')}</span>`]
    .filter(Boolean).join(' · ');
  return `<label class="ck"><input type="checkbox" data-act="done"${x.done ? ' checked' : ''} aria-label="${esc(x.text)} gekauft"></label>
    <div class="t"><button class="txt" data-act="edit" title="Antippen zum Ändern"><b>${esc(x.text)}</b>${info ? `<small>${info}</small>` : ''}</button></div>
    <button class="like${mine ? ' on' : ''}" data-act="like" aria-pressed="${mine}" aria-label="${esc(x.text)} gefällt mir, ${likers.length} Likes">♥ ${likers.length}</button>
    <button class="del" data-act="del" aria-label="${esc(x.text)} löschen">×</button>`;
}

function renderItems() {
  for (const c of CATS) {
    if (editing?.cat === c.k) continue; // beim Tippen nichts verschieben, danach wird neu gezeichnet
    const list = items.filter(x => x.cat === c.k)
      .sort((a, b) => a.done - b.done || fans(b).length - fans(a).length || a.t - b.t);
    $('n-' + c.k).textContent = list.length || '';
    patch($('l-' + c.k), 'li', list.length
      ? list.map(x => ({ id: x.id, cls: x.done ? 'done' : '', html: itemHtml(x) }))
      : [{ id: '', cls: 'empty', html: ready ? 'Noch nichts eingetragen.' : '' }]);
  }
}
function render() { renderPeople(); renderItems(); }

// ---------- Text bearbeiten ----------
function startEdit(li, x) {
  const mine = editing = { cat: x.cat };
  const input = document.createElement('input');
  Object.assign(input, { value: x.text, maxLength: 200, autocomplete: 'off', enterKeyHint: 'done' });
  input.setAttribute('aria-label', 'Eintrag ändern');
  li.querySelector('.t').replaceChildren(input);
  input.focus();
  let finished = false;
  const finish = (keep, wait = 0) => {
    if (finished) return;
    finished = true;
    li.source = null; // Zeile neu zeichnen
    const text = input.value.trim();
    if (keep && text && text !== x.text) change(x.id, { text });
    setTimeout(() => {
      if (editing === mine) editing = null;
      renderItems();
    }, wait);
  };
  // Kurz warten: Wer direkt etwas anderes antippt, soll es treffen, bevor die Liste sich verschiebt.
  input.addEventListener('blur', () => finish(true, 250));
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
}

// ---------- Person entfernen (mit Nachfrage) ----------
function askKick(p) {
  $('dlgT').textContent = `${p.name} entfernen?`;
  $('dlgP').textContent = 'Die Wünsche dieser Person bleiben in der Liste, aber ohne Namen. Ihre Likes werden nicht mehr gezählt.';
  $('dlgYes').onclick = () => { $('dlg').close(); remove('leute', p); };
  $('dlg').showModal();
}
$('dlgNo').onclick = () => $('dlg').close();

// ---------- Bedienung ----------
function blocked(needPerson) {
  if (!ready) { toast('Die Liste ist noch nicht verbunden. Bitte warte kurz.'); return true; }
  if (needPerson && !personName(me)) {
    toast(people.length ? 'Tippe zuerst oben auf deinen Namen.' : 'Trag zuerst oben deinen Namen ein.', 'Nach oben',
      () => $('who').scrollIntoView({ block: 'start' }));
    return true;
  }
  return false;
}
function setMe(id) { me = id; save(ME_KEY, id); render(); }

document.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target, input = form.elements.t, text = input.value.trim();
  if (!text) return;
  if (form.id === 'fPerson') {
    if (blocked(false)) return;
    if (people.some(p => p.name.toLowerCase() === text.toLowerCase())) {
      toast(`${text} steht schon da. Tippe einfach auf den Namen.`);
      return;
    }
    const id = newId('leute');
    input.value = '';
    if (!personName(me)) setMe(id);
    create('leute', { id, name: text, t: Date.now() });
    return;
  }
  if (blocked(true)) return;
  input.value = '';
  create('eintraege', { id: newId('eintraege'), cat: form.dataset.cat, text, who: me, done: false, likes: [], t: Date.now() });
  input.focus();
});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, row = el.closest('[data-id]'), id = row.dataset.id;
  if (blocked(act === 'like')) { e.preventDefault(); return; }
  if (act === 'me') return setMe(id);
  if (act === 'kick') { const p = people.find(y => y.id === id); if (p) askKick(p); return; }
  const x = items.find(y => y.id === id);
  if (!x) return;
  if (act === 'done') change(id, { done: el.checked });
  if (act === 'like') change(id, { likes: x.likes.includes(me) ? fs.arrayRemove(me) : fs.arrayUnion(me) });
  if (act === 'edit') startEdit(row, x);
  if (act === 'del') remove('eintraege', x);
});
$('noteBtn').onclick = () => location.reload();

// ---------- Verbindung ----------
async function connect() {
  setReady(false);
  render();
  const { firebaseConfig, emulator } = setup;
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    return note('Die Seite ist noch nicht mit Firebase verbunden. Eintragen geht erst danach.');
  }
  const slow = setTimeout(() => {
    if (!ready) note('Gerade keine Verbindung. Prüfe dein Internet, dann geht es von selbst weiter.', true);
  }, 10000);

  let app, auth, store;
  try {
    [app, auth, store] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(`${FB}firebase-${m}.js`)));
  } catch (e) {
    console.warn(e);
    clearTimeout(slow);
    return note('Gerade keine Verbindung. Prüfe dein Internet. Falls du einen Werbeblocker nutzt, schalte ihn für diese Seite aus.', true);
  }
  try {
    const a = app.initializeApp(firebaseConfig);
    const au = auth.getAuth(a);
    if (emulator) auth.connectAuthEmulator(au, emulator.auth, { disableWarnings: true });
    await auth.signInAnonymously(au);
    db = store.initializeFirestore(a, {
      localCache: store.persistentLocalCache({ tabManager: store.persistentMultipleTabManager() }),
    });
    if (emulator) store.connectFirestoreEmulator(db, ...emulator.firestore);
    fs = store;
  } catch (e) {
    console.warn(e);
    clearTimeout(slow);
    return note(e.code === 'auth/network-request-failed' ? 'Gerade keine Verbindung. Prüfe dein Internet.'
      : ['auth/operation-not-allowed', 'auth/admin-restricted-operation', 'auth/configuration-not-found'].includes(e.code)
        ? 'In Firebase ist die anonyme Anmeldung noch nicht eingeschaltet.'
        : `Die Anmeldung bei Firebase hat nicht geklappt (${e.code || e.message}).`, true);
  }

  const cached = { leute: true, eintraege: true }, loaded = new Set();
  let offlineTimer;
  const listen = (col, set) => fs.onSnapshot(fs.collection(db, col), { includeMetadataChanges: true }, s => {
    set(s.docs.map(d => ({ ...d.data(), id: d.id })));
    cached[col] = s.metadata.fromCache;
    // Eine leere Liste aus dem Zwischenspeicher heißt nur: noch nie geladen.
    if (!s.metadata.fromCache || s.size) loaded.add(col);
    if (loaded.size === 2 && !ready) { clearTimeout(slow); setReady(true); note(''); }
    clearTimeout(offlineTimer);
    if (ready && !cached.leute && !cached.eintraege) note('');
    else if (ready) offlineTimer = setTimeout(() => note('Gerade keine Verbindung. Du kannst weiter eintragen, es wird später gespeichert.'), 3000);
    render();
  }, e => {
    console.warn(e);
    clearTimeout(slow);
    clearTimeout(offlineTimer);
    setReady(false);
    note(e.code === 'permission-denied' ? 'Firebase erlaubt den Zugriff nicht. Bitte die Firestore-Regeln prüfen.'
      : `Die Liste konnte nicht geladen werden (${e.code || 'Fehler'}).`, true);
  });
  listen('leute', v => { people = v.sort((a, b) => a.t - b.t); });
  listen('eintraege', v => { items = v; });
}
connect();
