// Put the pages in the folder given as the first argument: node build.mjs OUT [SITE]
// SITE is the folder of draconitic.com, whose header and footer the pages carry.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url)), [out = join(here, 'dist'), site] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
await build({ entryPoints: ['home', 'run', 'raffle', 'giveaway', 'holders', 'draw'].map((n) => join(here, 'src', n + '.js')), bundle: true, minify: true, format: 'esm', target: 'es2022', outdir: out, legalComments: 'none' });
cpSync(join(here, 'page'), out, { recursive: true });
const v = (f) => createHash('sha256').update(readFileSync(join(out, f))).digest('hex').slice(0, 10);

const shell = site ? readFileSync(join(site, 'index.html'), 'utf8') : '';
const part = (from, to) => { const a = shell.indexOf(from), b = shell.indexOf(to, a); return a < 0 || b < 0 ? '' : shell.slice(a, b + to.length); };
const header = part('<a class="fg-skip"', '</header>'), footer = part('<!-- partial:footer:start -->', '<!-- partial:footer:end -->');
const styles = /\/styles\.css\?v=\w+/.exec(shell)?.[0] || '/styles.css', shellJs = /\/fg-shell\.js\?v=\w+/.exec(shell)?.[0] || '/fg-shell.js';
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'";

for (const f of readdirSync(join(here, 'pages'))) {
  const raw = readFileSync(join(here, 'pages', f), 'utf8'), cut = raw.indexOf('\n---\n');
  const m = Object.fromEntries(raw.slice(0, cut).split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
  const url = `https://draconitic.com/glass-bowl/${m.path}`;
  const html = `<!DOCTYPE html>
<html lang="en" data-site="draconitic">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="referrer" content="no-referrer">
  <title>${m.title}</title>
  <meta name="description" content="${m.description}">
  <link rel="canonical" href="${url}">
  ${m.robots ? `<meta name="robots" content="${m.robots}">` : `<meta property="og:type" content="website">
  <meta property="og:site_name" content="Draconitic">
  <meta property="og:title" content="${m.social || m.title}">
  <meta property="og:description" content="${m.description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="https://draconitic.com/glass-bowl/card.png">
  <meta name="twitter:card" content="summary_large_image">`}
  <meta name="theme-color" content="#111315">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="preload" href="/fonts/public-sans-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${styles}">
  <link rel="stylesheet" href="/glass-bowl/bowl.css?v=${v('bowl.css')}">
  ${m.script ? `<script type="module" src="/glass-bowl/${m.script}?v=${v(m.script)}"></script>` : ''}
  <script src="${shellJs}" defer></script>
</head>
<body>
${header}
${raw.slice(cut + 5).trim()}
${footer}
</body>
</html>
`;
  mkdirSync(join(out, m.path), { recursive: true });
  writeFileSync(join(out, m.path, 'index.html'), html);
}
