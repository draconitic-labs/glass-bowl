// The files people keep, in a real browser: node walk-files.mjs BASE SHOTS PUPPETEER lottery|giveaway|holders
// lottery: the results file of a school draw, with cells that spreadsheets like to change.
// giveaway: entrants with email addresses, the private file opened again before and after the draw.
// holders: ticket holders who gave an email address.
// Each seals one real list on the register at BASE, with made-up entries.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [base, shots, puppeteerAt, what, title = { lottery: 'A made-up school', holders: 'A made-up raffle by email' }[what] || 'A made-up giveaway by email'] = process.argv.slice(2), files = join(shots, `${what}-${Date.now()}`);
mkdirSync(files, { recursive: true });
const b = await createRequire(import.meta.url)(puppeteerAt).launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-first-run'] });
const wait = (ms) => new Promise((f) => setTimeout(f, ms)), sent = [];
await (await b.target().createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: files });
async function open(path, w = 1360, h = 900) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  p.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log('console', m.text())); p.on('pageerror', (e) => console.log('ERROR', e.message));
  p.on('dialog', (d) => d.accept());
  p.on('request', (r) => sent.push(r.url().split('#')[0] + (r.postData() || '')));
  await p.goto(base + path, { waitUntil: 'networkidle0' }); return p;
}
const text = (p, id) => p.$eval('#' + id, (e) => (e.value ?? e.innerText).replace(/\s+/g, ' ').trim());
const shot = async (p, n) => { await p.bringToFront(); await p.screenshot({ path: join(shots, `files-${n}.png`), fullPage: true }); };
const put = (p, id, v) => p.$eval('#' + id, (e, x) => { e.value = x; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }, v);
const file = (part) => join(files, readdirSync(files).find((f) => f.includes(part)));
const again = async (path, f, id) => { const p = await open(path); await p.bringToFront(); await (await p.$('#old')).uploadFile(f); await wait(700); console.log('  opened again:', await text(p, 'done-number'), '|', await text(p, id)); return p; };
// Asked over and over, because one long wait runs into the browser's own time limit.
const until = async (p, id, key, was) => { for (let i = 0; i < 150; i++) { if (await p.$eval('#' + id, (e, k) => e[k], key) !== was) return; await wait(2000); } throw new Error(`${id} never changed`); };
const names = [];

if (what === 'lottery') {
  const rows = [['=1+1', 'K', 'Quill', 'yes', '007', '3/4/2021'], ['=HYPERLINK("https://example.com","Ben")', 'K', 'Marsh', '', '0012', '2021-04-03'], ["O'Neil, Zoë", 'K', 'O\'Neil', '', '1E5', '4/3/2021'], ['-Ann Rao', 'K', 'Rao', '', '100', ''], ['@cleo', 'K', 'Rao', '', '101', ''], ['+44 20', '1-2', 'Lind', '', '102', ''], ['Fay "Fifi" Mori', '1-2', 'Mori', '', '103', ''], ['李 雷', '1-2', 'Li', 'yes', '104', ''], ['Max Vale', '1-2', 'Vale', '', '105', ''], ['Two\nLines', '1-2', 'Vale', '', '106', '']];
  names.push('Zoë', 'Max Vale', '雷');
  const q = (c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c), p = await open('/glass-bowl/run/');
  await put(p, 'text', ['Name,Grade,Family,Brother or sister here,Student number,Born', ...rows.map((r) => r.map(q).join(','))].join('\n')); await wait(600);
  console.log('read:', await text(p, 'in-say'));
  await p.$$eval('#seats input', (all) => all.forEach((e) => { e.value = 2; e.dispatchEvent(new Event('input')); }));
  await p.type('#title', title); const at = new Date(Date.now() + 200e3); await put(p, 'at', new Date(at - at.getTimezoneOffset() * 6e4).toISOString().slice(0, 16));
  if (at.getSeconds() > 0) await p.$eval('#at', (e, v) => { e.step = 1; e.value = v; }, new Date(at - at.getTimezoneOffset() * 6e4).toISOString().slice(0, 19));
  await p.click('#seal'); await p.waitForFunction(() => !document.getElementById('done').hidden, { timeout: 20000 });
  await p.click('#get-codes'); await p.click('#get-keep'); await wait(800);
  const l = await again('/glass-bowl/run/', file('KEEP'), 'done-title');
  await until(l, 'draw', 'disabled', true); await l.bringToFront(); await l.click('#draw');
  await l.waitForFunction(() => !document.getElementById('after').hidden, { timeout: 30000 }); await l.click('#get-results'); await wait(800);
  const live = readFileSync(file('results'), 'utf8').match(/(^|[,\n])"?[=+@-][^,\n]*/g); console.log('drawn:', await text(l, 'draw-say'), '| cells a spreadsheet would run:', live?.length || 'none'); await shot(l, 'lottery');
} else if (what === 'holders') {
  const p = await open('/glass-bowl/holders/'); await put(p, 'to', '20');
  await put(p, 'names', '1\tAda Quill\t812-555-0142\n2 Ben Marsh <ben@example.com>\n3 Cleo Tan'); console.log('more than a name:', await text(p, 'in-say'));
  await put(p, 'names', '1-4 ada.quill@example.com\n5, 7 Ben.Marsh@Example.com\n8,"99red@example.org"\n9\t1.2@example.org\n10-14 Hana Petrov'); console.log('list:', await text(p, 'in-say')); names.push('ada.quill', 'ben.marsh', '99red', 'hana');
  await p.type('#title', title); await p.click('#seal'); await p.waitForFunction(() => !document.getElementById('done').hidden, { timeout: 20000 });
  const post = await text(p, 'notice'), link = post.match(/\/glass-bowl\/draw\/\S+/)[0]; console.log('post:', post); console.log('sheet:', (await text(p, 'cert-sheet')).match(/Scan this[^.]*\./)[0]);
  await p.click('#get-keep'); await wait(800); const l = await again('/glass-bowl/holders/', file('KEEP'), 'done-title'); await put(l, 'drawn', '7'); await l.click('#draw button'); console.log('after:', await text(l, 'notice'), '| names shown:', await l.$eval('#named', (e) => e.checked));
  const seen = await open(link, 390, 844); for (const [n, who] of [['5', 'ben.marsh@example.com'], ['5', 'Ben Marsh'], ['8', '99RED@example.org'], ['9', '1.2@example.org'], ['12', 'hana petrov'], ['12', '']]) { await seen.bringToFront(); await put(seen, 'h-number', n); await put(seen, 'h-name', who); await seen.click('#h-ask button'); console.log('  ', n, who, '→', await text(seen, 'h-mine')); }
  await shot(seen, 'holders-phone'); console.log('phone overflow', await seen.evaluate(() => document.documentElement.scrollWidth - innerWidth));
} else {
  const list = ['ada.quill@example.com', 'Ben.Marsh@Example.com', 'cleo+news@example.org', "o'neil@example.com", 'ZOË@exämple.com', 'dev_stone@example.net', 'BEN.MARSH@example.COM', 'fay@example.com', 'gus-mori@example.co.uk', 'hana@example.com', 'ivo@example.com', 'jun@example.com'];
  names.push(...list.map((x) => x.split('@')[0].toLowerCase()));
  const p = await open('/glass-bowl/giveaway/'); await put(p, 'names', list.join('\n')); 
  await put(p, 'names', 'Ada Quill <ada.quill@example.com>\nben@example.com,\n@fay@social.example\ncleo@example.com'); console.log('more than an address:', await text(p, 'in-say')); await put(p, 'names', list.join('\n')); console.log('typed:', await text(p, 'in-say'));
  await put(p, 'winners', '2'); await p.type('#title', title); await p.$eval('#soon', (e) => { e.options[0].value = '2.4'; });
  await p.click('#seal'); await p.waitForFunction(() => !document.getElementById('done').hidden, { timeout: 20000 });
  const post = await text(p, 'notice'), link = post.match(/\/glass-bowl\/draw\/\S+/)[0]; console.log('post:', post);
  await p.click('#get-keep'); await wait(800); const early = file('KEEP');
  const seen = await open(link, 390, 844), ask = async (n) => { await seen.bringToFront(); await put(seen, 'g-name', n); await seen.click('#g-ask button'); return text(seen, 'g-mine'); };
  for (const n of ['ben.marsh@example.com', ' CLEO+NEWS@example.org ', "O'NEIL@example.com", 'O’Neil@example.com', 'zoë@exämple.com', 'mailto:fay@example.com', 'Ben Marsh', 'ada@example.com']) console.log('  before,', JSON.stringify(n), '→', await ask(n));
  await shot(seen, 'give-phone'); await p.close();                                   // the organizer's page is gone
  const l = await again('/glass-bowl/giveaway/', early, 'clock'); await until(l, 'after', 'hidden', true);
  console.log('drawn:', await text(l, 'won'), '|', await text(l, 'draw-say')); console.log('post:', await text(l, 'notice'), '| names shown:', await l.$eval('#named', (e) => e.checked));
  await l.bringToFront(); await l.click('#get-record'); await l.click('#get-open'); await wait(800); await shot(l, 'give-drawn');
  const old = await again('/glass-bowl/giveaway/', early, 'won'); await old.waitForFunction(() => !document.getElementById('after').hidden, { timeout: 20000 }).catch(() => {});
  console.log('early file after the draw:', await text(old, 'won'), '|', await text(old, 'draw-say'));
  await old.bringToFront(); await old.click('#get-keep'); await wait(900); const kept = readdirSync(files).filter((f) => f.includes('KEEP')); console.log(kept.join(' '));
  const late = join(files, kept.find((f) => readFileSync(join(files, f), 'utf8').includes('"result": "result'))), done = await again('/glass-bowl/giveaway/', late, 'won'); console.log('file kept after the draw:', await text(done, 'draw-say'));
  await done.click('#named'); const full = (await text(done, 'notice')).match(/\/glass-bowl\/draw\/\S+/)[0]; console.log('with names:', await text(done, 'notice'));
  const pub = await open(full); console.log('public:', await text(pub, 'g-won'), '|', await text(pub, 'g-checks'));
  for (const n of ['ben.marsh@example.com', 'jun@example.com', 'Ben Marsh']) console.log('  after,', n, '→', await (async () => { await seen.bringToFront(); await seen.goto('about:blank'); await seen.goto(base + link, { waitUntil: 'networkidle0' }); return ask(n); })());
  console.log(readFileSync(file('record'), 'utf8').split('IN THE ORDER DRAWN')[1]);
  const wrong = await open('/glass-bowl/giveaway/'); await (await wrong.$('#old')).uploadFile(file('observer')); await wait(500); console.log('wrong file:', await text(wrong, 'seal-say'), '| form still there:', await wrong.$eval('#make', (e) => !e.hidden));
}
console.log('a name was sent:', names.filter((n) => sent.some((s) => s.toLowerCase().includes(n) || s.toLowerCase().includes(encodeURIComponent(n)))).join() || 'no', '| outside:', [...new Set(sent.filter((s) => /^https?:/.test(s) && !s.startsWith(base)).map((s) => new URL(s.split(/[\n{]/)[0]).host))].join() || 'nothing');
console.log('FILES', files, readdirSync(files).join(' ')); await b.close();
