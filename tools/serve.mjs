// Servidor estático simples para desenvolvimento local (sem dependências).
// Uso: npm run dev   →  http://localhost:5173
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 5173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml'
};
// Usa a mesma CSP do arquivo _headers para que problemas de política apareçam já no desenvolvimento.
const CSP = (await readFile(join(root, '_headers'), 'utf8').catch(() => ''))
  .match(/Content-Security-Policy:\s*(.+)/)?.[1]?.replace(/;\s*upgrade-insecure-requests/, '') || '';
const BLOCKED = /^\/(node_modules|tests|tools|database|supabase|dist|\.git)(\/|$)|\/\.[^/]+|^\/(package(-lock)?\.json|vercel\.json|_headers|README\.md)$/;

// MOCK=1 → modo de teste de interface: troca a biblioteca do Supabase por um mock em memória
// (tests/mock/supabase-mock.js). Nunca use em produção; o build (dist/) não inclui o mock.
const MOCK = process.env.MOCK === '1';

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (MOCK && path === '/__mock__/supabase.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(await readFile(join(root, 'tests/mock/supabase-mock.js')));
      return;
    }
    if (MOCK && path === '/js/core/supabase.js') {
      const src = (await readFile(join(root, path.slice(1)), 'utf8'))
        .replace("'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'", "'/__mock__/supabase.js'")
        .replace('if (isSupabaseConfigured) {', 'if (true) { console.warn("[CaioSystem] MODO MOCK DE TESTES");');
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(src);
      return;
    }
    if (BLOCKED.test(path)) { res.writeHead(404).end('Not found'); return; }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    const info = await stat(file).catch(() => null);
    const target = info?.isFile() ? file : join(root, '404.html');
    const body = await readFile(target);
    res.writeHead(info?.isFile() ? 200 : 404, {
      'Content-Type': TYPES[extname(target)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      ...(CSP ? { 'Content-Security-Policy': CSP } : {}),
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': 'no-store'
    });
    res.end(body);
  } catch (err) {
    res.writeHead(500).end(String(err));
  }
}).listen(port, () => console.log(`CaioSystem em http://localhost:${port}${MOCK ? ' (MODO MOCK DE TESTES)' : ''}`));
