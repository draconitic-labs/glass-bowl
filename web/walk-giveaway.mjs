// Goes through a giveaway in a browser: node walk-giveaway.mjs BASE SHOTS PUPPETEER [TITLE]
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [base, shots, puppeteerAt, title = 'A made-up giveaway'] = process.argv.slice(2), files = join(shots, 'give-' + Date.now());
const puppeteer = createRequire(import.meta.url)(puppeteerAt);
mkdirSync(files, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-first-run'] });
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const cdp = await b.target().createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: files });
const outside = new Set();
async function open(path, w = 1360, h = 900) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h });
  p.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log('console', path.slice(0, 40), m.text()));
  p.on('pageerror', (e) => console.log('ERROR', path.slice(0, 40), e.message));
  p.on('request', (r) => { if (/ada|quill|marsh/i.test(r.url() + (r.postData() || ''))) console.log('NAME SENT', r.url()); if (!r.url().startsWith(base) && !/^(blob|data):/.test(r.url())) outside.add(new URL(r.url()).host); });
  await p.goto(base + path, { waitUntil: 'networkidle0' });
  return p;
}
const shot = async (p, name) => { await p.bringToFront(); await p.screenshot({ path: join(shots, name + '.png'), fullPage: true }); };
const text = (p, id) => p.$eval('#' + id, (e) => (e.value ?? e.innerText).replace(/\s+/g, ' '));
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const ask = async (p, n) => { await p.bringToFront(); await p.$eval('#g-name', (e) => { e.value = ''; }); await p.type('#g-name', n); await p.click('#g-ask button'); return text(p, 'g-mine'); };

const run = await open('/glass-bowl/giveaway/');
const names = ['@ada_quill', '@Ben.Marsh', 'Cleo Rao', '@dev_stone', 'Eli Lind', '@fay', '@gus.mori', 'Hana Petrov', '@ivo', '@jun_park', '@kit', 'Lea Osei', '@max_vale', '@ADA_quill', '@nia'];
await run.$eval('#names', (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, names.join('\n'));
console.log('typed:', await text(run, 'in-say'));
await run.select('#twice', 'each'); await run.$eval('#winners', (e) => { e.value = '3'; });
await run.click('#seal'); console.log('no title:', await text(run, 'seal-say'));
await run.type('#title', title); await run.$eval('#soon', (e) => { e.options[0].value = '2.3'; });
await shot(run, 'give-make'); await run.click('#seal'); await wait(4000);
console.log('seal:', await text(run, 'seal-say'), await text(run, 'done-number'), '|', await text(run, 'notice')); await shot(run, 'give-sealed');
await run.click('#get-keep');
const link = (await text(run, 'notice')).match(/\/glass-bowl\/draw\/\S+/)[0];
const small = await open('/glass-bowl/giveaway/', 390, 844); console.log('phone overflow', await over(small)); await shot(small, 'give-phone'); await small.close();
const page = await open(link), phone = await open(link, 390, 844), bare = await open(link.split('#')[0]);
console.log('before:', await text(page, 'state'), '|', await text(page, 'g-clock'), '|', await text(page, 'g-rule'));
console.log(await ask(page, 'ADA_QUILL')); console.log(await ask(page, 'somebody')); await ask(page, '@ada_quill'); await shot(page, 'give-before');
console.log('without the key:', await text(bare, 'g-mine'));
await run.bringToFront();
for (let i = 0; i < 60 && !(await text(run, 'won')); i++) await wait(4000);
console.log('drawn:', await text(run, 'won'), '|', await text(run, 'draw-say')); console.log(await text(run, 'notice')); await shot(run, 'give-drawn');
await run.click('#get-record'); await wait(400); await run.click('#get-open'); await wait(800);
const result = (await text(run, 'notice')).match(/\/glass-bowl\/draw\/\S+/)[0], after = await open(result);
console.log('after:', await text(after, 'state'), '|', await text(after, 'g-won'), '|', await text(after, 'g-checks')); console.log(await ask(after, 'ada_quill')); console.log(await ask(after, 'nobody'));
await shot(after, 'give-after');
const lied = await open(result + '&w=%40nobody'); console.log('a name added:', await text(lied, 'g-won'));
await page.bringToFront(); await wait(6000); console.log('the open page:', await text(page, 'state'), '|', await text(page, 'g-won'), await text(page, 'g-clock'), '|', await text(page, 'g-next'), '|', await text(page, 'g-mine'));
await phone.bringToFront(); await wait(5000); console.log('phone overflow', await over(phone)); await shot(phone, 'give-after-phone');
await (await after.$('#file')).uploadFile(join(files, readdirSync(files).find((f) => f.includes('observer')))); await wait(800); console.log('file:', await text(after, 'whole'));
console.log('outside:', [...outside].join(' ') || 'nothing', '| files:', readdirSync(files).join(' '));
console.log(readFileSync(join(files, readdirSync(files).find((f) => f.includes('record'))), 'utf8'));
console.log('LINK', result);
await b.close();
