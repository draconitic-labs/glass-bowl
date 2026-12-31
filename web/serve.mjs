// Look at the pages before they're published: node serve.mjs PORT PAGES SITE API
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const [port, pages, site, api] = process.argv.slice(2);
const TYPE = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (path.startsWith('/glass-bowl/api/')) {
    const body = []; for await (const c of req) body.push(c);
    const r = await fetch(api + path, { method: req.method, body: req.method === 'POST' ? Buffer.concat(body) : undefined });
    res.writeHead(r.status, { 'content-type': r.headers.get('content-type') });
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  for (const root of [pages, site]) for (const end of ['', '/index.html', '.html']) {
    const f = join(root, path + end);
    if (existsSync(f) && statSync(f).isFile()) { res.writeHead(200, { 'content-type': TYPE[extname(f)] || 'application/octet-stream' }); return createReadStream(f).pipe(res); }
  }
  res.writeHead(404); res.end();
}).listen(+port, '127.0.0.1');
