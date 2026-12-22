// Bedient die Seite in echten Browsern gegen den Firebase-Emulator.
// SHOTS=/pfad legt Bildschirmfotos ab.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = createServer(async (q, r) => {
  try {
    const p = normalize(new URL(q.url, 'http://x').pathname), f = p === '/' ? '/index.html' : p;
    const body = await readFile(join(root, f));
    r.writeHead(200, { 'content-type': types[extname(f)] || 'text/plain' }).end(body);
  } catch { r.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise(ok => server.once('listening', ok));
const URL_ = `http://127.0.0.1:${server.address().port}/`;

const config = `export const firebaseConfig={apiKey:'x',projectId:'demo-seite',appId:'x'};
export const emulator={auth:'http://127.0.0.1:9199',firestore:['127.0.0.1',8180]};`;
const browser = await chromium.launch();
let bad = 0;
const t0 = Date.now();
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5), ok ? 'ok    ' : 'FEHLER', name, ok ? '' : info); };
const js = body => ({ contentType: 'text/javascript', body });

async function open({ cfg = config, sdk = true, errors = [], ...opt } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', ...opt });
  ctx.setDefaultTimeout(10000);
  if (cfg) await ctx.route('**/firebase-config.js', r => r.fulfill(js(cfg)));
  await ctx.route('https://www.gstatic.com/**', async r => sdk
    ? r.fulfill(js(await readFile(join(here, 'node_modules/firebase', r.request().url().split('/').pop())))) : r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL_);
  return Object.assign(page, { errors });
}
const ready = p => p.waitForFunction(() => !document.body.classList.contains('locked') && document.getElementById('note').hidden);
const addPerson = async (p, n) => { await p.fill('#fPerson input', n); await p.press('#fPerson input', 'Enter'); await chip(p, n).waitFor(); };
const chip = (p, n) => p.locator('.pn', { hasText: new RegExp(`^${n}$`) });
const row = (p, t) => p.locator('li', { has: p.locator('b', { hasText: new RegExp(`^${t}$`) }) });
const add = async (p, cat, t) => { const i = p.locator(`form[data-cat=${cat}] input`); await i.fill(t); await i.press('Enter'); await row(p, t).waitFor(); };
const has = (p, t, s) => row(p, t).filter({ hasText: s }).waitFor().then(() => true, () => false);
const act = (p, t, a) => row(p, t).locator(`[data-act=${a}]`);
const toast = p => p.locator('#toast');

// Fehlerbilder, unabhängig voneinander und daher gleichzeitig
async function failures() {
  const text = async (o, want, name) => {
    const p = await open(o);
    const ok = await p.locator('#note', { hasText: want }).waitFor().then(() => true, () => false);
    check(name, ok, await p.locator('#note').textContent());
    await p.context().close();
  };
  await Promise.all([
    text({ cfg: config.replace("apiKey:'x'", "apiKey:''") }, 'noch nicht mit Firebase verbunden', 'Hinweis ohne Firebase-Daten'),
    text({ sdk: false }, 'Werbeblocker', 'Hinweis bei blockiertem Firebase'),
    text({ cfg: config.replace('9199', '9') }, 'Gerade keine Verbindung', 'Hinweis bei gescheiterter Anmeldung'),
    (async () => {
      const p = await open({ javaScriptEnabled: false });
      check('Hinweis ohne JavaScript', (await p.content()).includes('braucht JavaScript'));
      await p.context().close();
    })(),
  ]);
}

async function flow() {
  const [a, b] = await Promise.all([open(), open({ viewport: { width: 1200, height: 900 }, colorScheme: 'dark' })]);
  await Promise.all([ready(a), ready(b)]);

  await a.fill('form[data-cat=kaese] input', 'x'); await a.press('form[data-cat=kaese] input', 'Enter');
  check('ohne Namen kein Eintrag, Text bleibt stehen', await a.locator('form[data-cat=kaese] input').inputValue() === 'x' && (await toast(a).textContent()).includes('Namen'));
  await a.fill('form[data-cat=kaese] input', '');
  for (const n of ['Anna', 'Ben', 'Cem']) await addPerson(a, n);
  await a.fill('#fPerson input', 'anna'); await a.press('#fPerson input', 'Enter');
  check('doppelter Name abgelehnt', await a.locator('.pn').count() === 3 && (await toast(a).textContent()).includes('steht schon da'));
  await a.fill('#fPerson input', '');
  check('erster Name ist ausgewählt', (await a.locator('.pc.on').textContent()).includes('Anna'));
  await chip(b, 'Ben').click();

  const list = { kaese: 'Raclettekäse', fleisch: 'Speck', gemuese: 'Paprika', beilagen: 'Kartoffeln', saucen: 'Kräuterquark', getraenke: 'Apfelschorle', dessert: 'Mandarinen', weiteres: 'Servietten' };
  for (const [c, t] of Object.entries(list)) await add(a, c, t);
  check('zweites Gerät sieht alle 8', await row(b, 'Servietten').waitFor().then(async () => await b.locator('li[data-id]:not(.empty)').count() === 8));

  // Gleichzeitig: beide ohne Verbindung liken und abhaken, dann beide wieder online
  await Promise.all([a, b].map(p => p.context().setOffline(true)));
  await act(a, 'Speck', 'like').click(); await act(b, 'Speck', 'like').click(); await act(b, 'Speck', 'done').click();
  await add(a, 'kaese', 'Gouda');
  check('Offline-Hinweis', await a.locator('#note', { hasText: 'später gespeichert' }).waitFor({ timeout: 25000 }).then(() => true, () => false));
  await Promise.all([a, b].map(p => p.context().setOffline(false)));
  await Promise.all([a, b].map(p => p.waitForFunction(() => document.getElementById('note').hidden, null, { timeout: 40000 })));
  for (const [n, p] of [['A', a], ['B', b]])
    check(`gleichzeitige Likes und Häkchen bleiben (${n})`, await has(p, 'Speck', '♥ Anna, Ben') && await act(p, 'Speck', 'done').isChecked(), await row(p, 'Speck').textContent());
  check('offline Eingetragenes kommt an', await has(b, 'Gouda', 'von Anna'));

  await act(b, 'Gouda', 'like').click();
  check('Beliebtes steht oben', await b.locator('#l-kaese li').first().filter({ hasText: 'Gouda' }).waitFor().then(() => true, () => false));
  await act(b, 'Gouda', 'like').click();
  check('Like zurücknehmen', await has(a, 'Gouda', '♥ 0'));

  // Bearbeiten, während jemand anderes die Liste ändert
  await act(a, 'Gouda', 'edit').click();
  const edit = a.getByLabel('Eintrag ändern');
  await edit.fill('Bergkäse'); await edit.evaluate(i => i.setSelectionRange(2, 2));
  await a.evaluate(() => { window.edit = document.activeElement; });
  await act(b, 'Raclettekäse', 'like').click(); await add(b, 'kaese', 'Feta'); await act(b, 'Servietten', 'like').click();
  await has(a, 'Servietten', '♥ Ben');
  check('Bearbeiten bleibt ungestört', await a.evaluate(() => document.activeElement === window.edit && window.edit.selectionStart === 2 && window.edit.value === 'Bergkäse'));
  await act(a, 'Paprika', 'like').click();
  check('Bearbeiten speichert beim Wegtippen', await has(b, 'Bergkäse', 'von Anna'));
  check('der Klick beim Wegtippen zählt', await has(b, 'Paprika', '♥ Anna'));
  await act(a, 'Bergkäse', 'edit').click(); await edit.fill('Quatsch'); await edit.press('Escape');
  check('Escape verwirft', await has(a, 'Bergkäse', 'von Anna'));

  // Name eintippen, während Neues ankommt
  await a.fill('#fPerson input', 'Dora'); await a.locator('#fPerson input').evaluate(i => i.setSelectionRange(1, 1));
  await add(b, 'dessert', 'Eis'); await row(a, 'Eis').waitFor();
  check('Cursor im Namensfeld bleibt', await a.evaluate(() => document.activeElement.selectionStart === 1 && document.activeElement.value === 'Dora'));
  await a.fill('#fPerson input', '');

  // Löschen und rückgängig, mit Likes
  await act(a, 'Speck', 'del').click();
  await row(b, 'Speck').waitFor({ state: 'detached' });
  await a.click('#tBtn');
  check('Rückgängig bringt Eintrag samt Likes zurück', await has(b, 'Speck', '♥ Anna, Ben'));

  // Person entfernen: Nachfrage, abbrechen, bestätigen, rückgängig
  const kick = a.getByRole('button', { name: 'Anna entfernen' });
  await kick.click(); await a.click('#dlgNo');
  check('Abbrechen behält die Person', await chip(a, 'Anna').isVisible());
  await kick.click(); await a.click('#dlgYes');
  await chip(b, 'Anna').waitFor({ state: 'detached' });
  check('Likes zählen ohne entfernte Person', (await act(b, 'Speck', 'like').textContent()).trim() === '♥ 1');
  await a.click('#tBtn');
  await chip(b, 'Anna').waitFor();
  check('Rückgängig stellt auch die Auswahl wieder her', (await a.locator('.pc.on').textContent()).includes('Anna') && await has(b, 'Speck', '♥ Anna, Ben'));

  // Abgelehnte Aktion sperrt die Seite nicht
  await a.evaluate(() => { document.querySelector('form[data-cat=weiteres]').dataset.cat = 'gibtsnicht'; });
  await a.fill('form[data-cat=gibtsnicht] input', 'Test'); await a.press('form[data-cat=gibtsnicht] input', 'Enter');
  await toast(a).filter({ hasText: 'nicht gespeichert' }).waitFor();
  await a.evaluate(() => { document.querySelector('form[data-cat=gibtsnicht]').dataset.cat = 'weiteres'; });
  await add(a, 'weiteres', 'Teelichter');
  check('nach Ablehnung geht es weiter', await has(b, 'Teelichter', 'von Anna'));

  // Schadcode im Text
  await b.fill('form[data-cat=weiteres] input', '<img src=x onerror=window.boese=1>'); await b.press('form[data-cat=weiteres] input', 'Enter');
  await b.locator('li', { hasText: 'onerror' }).waitFor();
  check('HTML im Text bleibt Text', await b.locator('li img').count() === 0 && !(await b.evaluate(() => window.boese)));
  await b.locator('li', { hasText: 'onerror' }).locator('[data-act=del]').click();

  await a.reload(); await ready(a);
  check('Auswahl bleibt nach Neuladen', (await a.locator('.pc.on').textContent()).includes('Anna'));
  await add(a, 'beilagen', 'Donaudampfschifffahrtsgesellschaftskapitänsbaguette');

  // Darstellung
  for (const [w, h] of [[360, 740], [390, 844], [768, 1024], [1200, 900]]) for (const colorScheme of ['light', 'dark']) {
    await a.setViewportSize({ width: w, height: h }); await a.emulateMedia({ colorScheme });
    const r = await a.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('button,input:not([type=checkbox]),.ck')].filter(e => e.offsetParent)
        .map(e => [e.className || e.name, e.getBoundingClientRect()]).filter(([, q]) => q.width < 43.5 || q.height < 43.5).map(([n, q]) => `${n} ${q.width}x${q.height}`),
      font: [...document.querySelectorAll('input')].every(i => parseFloat(getComputedStyle(i).fontSize) >= 16 || i.type === 'checkbox'),
    }));
    check(`Darstellung ${w}px ${colorScheme}`, r.over <= 0 && !r.small.length && r.font, JSON.stringify(r));
    if (process.env.SHOTS) await a.screenshot({ path: join(process.env.SHOTS, `${w}-${colorScheme}.png`), fullPage: true });
  }
  // Der absichtlich abgelehnte Eintrag und die Offline-Phase erzeugen Netzwerkmeldungen, sonst darf nichts kommen.
  const err = [...a.errors, ...b.errors].filter(x => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(x));
  check('keine Konsolenfehler', !err.length, err.join('\n'));
}

try { await Promise.all([failures(), flow()]); } catch (e) { bad++; console.log('ABBRUCH', e); }
console.log(bad ? `${bad} Fehler` : 'Alles ok');
await browser.close(); server.close();
process.exit(bad ? 1 : 0);
