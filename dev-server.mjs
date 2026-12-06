// Local dev server that mimics Vercel: /api/* -> api/*.js handlers, everything else -> public/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
// load .env.local / .env
for (const f of ['.env.local', '.env']) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const PORT = Number(process.env.PORT || 3000);
// vercel.json "headers" rules, so local responses carry the same headers as production (sources here are plain regexes)
const VERCEL_HEADERS = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).headers || [];
const headerRules = VERCEL_HEADERS.map((r) => ({ re: new RegExp(`^${r.source}$`), headers: r.headers }));
const applyHeaders = (res, pathname) => { for (const r of headerRules) if (r.re.test(pathname)) for (const h of r.headers) res.setHeader(h.key, h.value); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  applyHeaders(res, url.pathname);
  try {
    if (url.pathname.startsWith('/api/')) {
      const file = path.join(root, url.pathname + '.js');
      if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
      req.query = Object.fromEntries(url.searchParams);
      const mod = await import(pathToFileURL(file).href);
      return await mod.default(req, res);
    }
    let p = path.join(root, 'public', url.pathname === '/' ? 'index.html' : url.pathname);
    if (!path.extname(p) && fs.existsSync(p + '.html')) p += '.html'; // cleanUrls, like Vercel
    if (!p.startsWith(path.join(root, 'public')) || !fs.existsSync(p)) p = path.join(root, 'public', 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', ...(url.pathname === '/actions.json' ? { 'Access-Control-Allow-Origin': '*' } : {}) });
    fs.createReadStream(p).pipe(res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end(String(e.message));
  }
}).listen(PORT, () => console.log(`Token Autopsy dev server → http://localhost:${PORT}`));
