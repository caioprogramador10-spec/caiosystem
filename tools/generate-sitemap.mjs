/**
 * Gera sitemap.xml para as páginas públicas.
 * Uso: npm run sitemap -- https://seu-dominio.com.br
 */
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https:\/\/[^\s/]+/.test(base)) {
  console.error('Informe a URL do site com https://, ex.: npm run sitemap -- https://caiosystem.com.br');
  process.exit(1);
}
const pages = ['', 'pages/servicos.html', 'pages/sobre.html', 'pages/portfolio.html', 'pages/contato.html', 'pages/orcamento.html', 'pages/acompanhar.html', 'pages/privacidade.html'];
const today = new Date().toISOString().slice(0, 10);
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${base}/${p}</loc><lastmod>${today}</lastmod><priority>${p === '' ? '1.0' : '0.7'}</priority></url>`).join('\n')}
</urlset>
`;
const out = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'sitemap.xml');
writeFileSync(out, xml);
console.log(`sitemap.xml gerado para ${base}`);
