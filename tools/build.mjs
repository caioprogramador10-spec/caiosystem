/**
 * Copia somente os arquivos públicos do site para dist/ (pasta a publicar).
 * Banco, testes, ferramentas, Edge Functions e node_modules ficam de fora.
 *
 * Ajustes feitos no build:
 *  - Insere a política de segurança (CSP do arquivo _headers) como <meta> em todas as
 *    páginas, para hospedagens que não aceitam cabeçalhos HTTP (ex.: GitHub Pages).
 *  - BASE_PATH: caminho em que o site será servido (padrão "/"). No GitHub Pages de um
 *    repositório comum é "/<nome-do-repositorio>/". Usado pela página 404, que precisa
 *    de caminhos absolutos.
 *  - Cria .nojekyll (o GitHub Pages não processa o site com Jekyll).
 *
 * Uso: npm run build            (ou: BASE_PATH=/caiosystem/ node tools/build.mjs)
 */
import { cpSync, rmSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const PUBLIC = ['index.html', '404.html', 'robots.txt', 'sitemap.xml', '_headers', 'vercel.json', 'pages', 'css', 'js', 'assets'];

let base = process.env.BASE_PATH || '/';
if (!base.startsWith('/')) base = `/${base}`;
if (!base.endsWith('/')) base += '/';

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const item of PUBLIC) {
  const src = join(root, item);
  if (existsSync(src)) cpSync(src, join(dist, item), { recursive: true });
}
writeFileSync(join(dist, '.nojekyll'), '');

// CSP em <meta>: frame-ancestors não é aceito em meta (o navegador ignora), então é removido.
const csp = (readFileSync(join(root, '_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)?.[1] || '')
  .split(';').map((s) => s.trim()).filter((s) => s && !s.startsWith('frame-ancestors')).join('; ');
const meta = `<meta http-equiv="Content-Security-Policy" content="${csp}">\n  <meta name="referrer" content="strict-origin-when-cross-origin">`;

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (extname(entry) === '.html') out.push(full);
  }
  return out;
}
for (const file of walk(dist)) {
  let html = readFileSync(file, 'utf8');
  if (csp && !html.includes('http-equiv="Content-Security-Policy"')) {
    html = html.replace(/<meta charset="UTF-8">/i, (m) => `${m}\n  ${meta}`);
  }
  if (file === join(dist, '404.html') && base !== '/') {
    html = html.replace(/(href|src)="\/(?!\/)/g, `$1="${base}`).replace('data-root="/"', `data-root="${base}"`);
  }
  writeFileSync(file, html);
}

console.log(`Site pronto em dist/ (caminho base: ${base}) — publique esta pasta.`);
