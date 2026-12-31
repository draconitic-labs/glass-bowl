// Goes through a whole draw in a browser: node walk.mjs BASE SHOTS PUPPETEER [quick]
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [base, shots, puppeteerAt, quick] = process.argv.slice(2);
const puppeteer = createRequire(import.meta.url)(puppeteerAt);
mkdirSync(shots, { recursive: true });
const files = join(shots, 'files'); mkdirSync(files, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-first-run'] });
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
async function open(path, w = 1360, h = 900) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h });
  p.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log('console', path, m.text()));
  p.on('pageerror', (e) => console.log('ERROR', path, e.message));
  p.on('request', (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) console.log('OUTSIDE REQUEST', r.url()); });
  await p.goto(base + path, { waitUntil: 'networkidle0' });
  return p;
}
const shot = (p, name, full) => p.screenshot({ path: join(shots, name + '.png'), fullPage: !!full });
const text = (p, id) => p.$eval('#' + id, (e) => e.innerText);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const home = await open('/glass-bowl/');
await home.click('#go'); await wait(1500); await shot(home, 'home-sealed');
await wait(9000); console.log('home:', await text(home, 'say')); await shot(home, 'home-drawn');
await home.click('#apart'); console.log('three:', await text(home, 'three-say')); await shot(home, 'home-full', true);
const small = await open('/glass-bowl/', 390, 844); console.log('phone overflow', await overflow(small)); await shot(small, 'home-phone', true); await small.close(); await home.close();

const run = await open('/glass-bowl/run/');
const cdp = await b.target().createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: files });
await run.click('#sample'); await wait(200);
await run.click('#practice'); await wait(3000); await shot(run, 'run-practice', true);
const smallRun = await open('/glass-bowl/run/', 390, 844); await smallRun.click('#sample'); await wait(200); console.log('phone overflow', await overflow(smallRun)); await shot(smallRun, 'run-phone', true); await smallRun.close();
if (!quick) {
  await run.type('#title', 'A made-up school, autumn 2027');
  const when = new Date(Math.ceil((Date.now() + 125e3) / 60e3) * 60e3);
  await run.$eval('#at', (e, v) => { e.value = v; }, new Date(when - when.getTimezoneOffset() * 6e4).toISOString().slice(0, 16));
  await run.click('#seal'); await wait(4000); console.log('seal:', await text(run, 'seal-say'), await text(run, 'done-number'));
  await run.click('#get-keep'); await wait(500); await run.click('#get-codes'); await wait(800); await shot(run, 'run-sealed', true);
  const codes = readFileSync(join(files, readdirSync(files).find((f) => f.endsWith('codes.csv'))), 'utf8').trim().split('\r\n').map((l) => l.split(','));
  const link = (name) => codes.find((r) => r[0] === name).at(-1).replace(/^https?:\/\/[^/]+/, '');
  const before = await open(link('Kit Osei')); console.log('before:', (await text(before, 'mine')).replace(/\n+/g, ' | ')); await shot(before, 'draw-before', true); await before.close();
  const lost = await open(link('Kit Osei').replace(/#.*/, '#AAAABBBBCCCCDDDD')); console.log('not in it:', (await text(lost, 'mine')).replace(/\n+/g, ' | ')); await lost.close();
  // Come back later with only the private file.
  await run.close({ runBeforeUnload: false });
  const later = await open('/glass-bowl/run/');
  await (await later.$('#old')).uploadFile(join(files, readdirSync(files).find((f) => f.endsWith('.json')))); await wait(500);
  await wait(Math.max(0, when - Date.now()) + 5000);
  await later.click('#draw'); await wait(6000); console.log('draw:', await text(later, 'draw-say'));
  await later.click('#get-results'); await wait(500); await later.click('#get-open'); await wait(800); await shot(later, 'run-drawn', true);
  for (const who of ['Kit Osei', 'Eli Stone', 'Rex Hahn']) { const p = await open(link(who)); console.log(who + ':', (await text(p, 'mine')).replace(/\n+/g, ' | ')); await shot(p, 'draw-' + who.split(' ')[0], true); await p.close(); }
  const phone = await open(link('Kit Osei'), 390, 844); console.log('phone overflow', await overflow(phone)); await shot(phone, 'draw-phone', true);
  await (await phone.$('#file')).uploadFile(join(files, readdirSync(files).find((f) => f.includes('observer')))); await wait(1500); console.log('observer:', await text(phone, 'whole'));
}
await b.close();
