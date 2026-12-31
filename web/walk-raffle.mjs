// Goes through a raffle in a browser: node walk-raffle.mjs BASE SHOTS PUPPETEER [TITLE]
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [base, shots, puppeteerAt, title = 'A made-up raffle'] = process.argv.slice(2);
const puppeteer = createRequire(import.meta.url)(puppeteerAt);
mkdirSync(join(shots, 'files'), { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-first-run'] });
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const cdp = await b.target().createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(shots, 'files') });
async function open(path, w = 1360, h = 900) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h });
  p.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log('console', path, m.text()));
  p.on('pageerror', (e) => console.log('ERROR', path, e.message));
  await p.goto(base + path, { waitUntil: 'networkidle0' });
  return p;
}
const shot = (p, name) => p.screenshot({ path: join(shots, name + '.png'), fullPage: true });
const text = (p, id) => p.$eval('#' + id, (e) => e.innerText.replace(/\s+/g, ' '));
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const ask = async (p, n) => { await p.bringToFront(); await p.$eval('#r-number', (e) => { e.value = ''; }); await p.type('#r-number', String(n)); await p.click('#r-ask button'); return text(p, 'r-mine'); };

const run = await open('/glass-bowl/raffle/');
await run.type('#to', '480'); await run.type('#unsold', '41, 300-32'); console.log('halfway:', await text(run, 'in-say'));
await run.type('#unsold', '0'); console.log('typed:', await text(run, 'in-say'));
await run.type('#title', title);
const at = new Date(Math.ceil((Date.now() + 125e3) / 60e3) * 60e3);
await run.$eval('#at', (e, v) => { e.value = v; }, new Date(at - at.getTimezoneOffset() * 6e4).toISOString().slice(0, 16));
await shot(run, 'raffle-make');
await run.click('#seal'); await wait(4000);
console.log('seal:', await text(run, 'seal-say'), await text(run, 'done-number')); await shot(run, 'raffle-sealed');
const path = '/glass-bowl/draw/?n=' + (await text(run, 'done-number')).split(' ')[1];
const small = await open('/glass-bowl/raffle/', 390, 844); console.log('phone overflow', await over(small)); await shot(small, 'raffle-phone');
const page = await open(path), phone = await open(path, 390, 844);
console.log('before:', await text(page, 'state'), '|', await text(page, 'r-clock'), '|', await text(page, 'r-rule'));
console.log(await ask(page, 42)); console.log(await ask(page, 41)); await ask(page, 42); await page.bringToFront(); await shot(page, 'raffle-before');
await wait(Math.max(0, at - Date.now()) + 14000);
console.log('after:', await text(page, 'r-won'), '|', await text(page, 'r-next'), '|', await text(page, 'r-mine'));
const first = +(await page.$eval('#r-won b', (e) => e.textContent)); console.log(await ask(page, first)); console.log(await ask(page, 41)); await ask(page, first);
await page.click('#r-file'); await wait(500);
await shot(page, 'raffle-after'); await phone.bringToFront(); console.log('phone overflow', await over(phone), await text(phone, 'r-won')); await shot(phone, 'raffle-after-phone');
await b.close();
