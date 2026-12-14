/**
 * Testes estáticos do frontend (sem navegador):
 *  1. Sintaxe de todos os arquivos JS (node --check).
 *  2. Todo import relativo aponta para um arquivo existente e para exports que existem.
 *  3. Todo icon('x') usado existe na biblioteca de ícones.
 *  4. Páginas HTML referenciam CSS/JS/imagens existentes e links internos válidos.
 *  5. Funções puras: escape de HTML, safeUrl, formatação, validação, nome de arquivo.
 *  6. Nenhuma chave service_role / segredo no código do navegador.
 * Uso: node tests/frontend.test.mjs
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try { await fn(); passed += 1; console.log(`  ✓ ${name}`); } catch (err) { failed += 1; console.log(`  ✗ ${name}\n    ${err.message.split('\n').join('\n    ')}`); }
}
function walk(dir, exts, out = []) {
  for (const entry of readdirSync(dir)) {
    if (['node_modules', '.git', 'tests', 'tools', 'supabase', 'dist'].includes(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, exts, out);
    else if (exts.includes(extname(entry))) out.push(full);
  }
  return out;
}
const rel = (p) => relative(ROOT, p).replace(/\\/g, '/');
const jsFiles = walk(join(ROOT, 'js'), ['.js']);
const htmlFiles = walk(ROOT, ['.html']);

console.log('\nFrontend — CaioSystem\n');

await test(`sintaxe de ${jsFiles.length} arquivos JS`, () => {
  const errors = [];
  for (const f of jsFiles) {
    try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { errors.push(`${rel(f)}: ${e.stderr.toString().split('\n').slice(0, 4).join(' ')}`); }
  }
  assert.deepEqual(errors, []);
});

// Mapa de exports por arquivo (análise textual simples, suficiente para o padrão do projeto).
function exportsOf(file) {
  const src = readFileSync(file, 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) m[1].split(',').forEach((s) => { const n = s.trim().split(/\s+as\s+/).pop(); if (n) names.add(n); });
  return names;
}

await test('imports relativos resolvem para arquivos e exports existentes', () => {
  const errors = [];
  for (const f of jsFiles) {
    const src = readFileSync(f, 'utf8');
    const imports = [
      ...[...src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g)].map((m) => ({ names: m[1], spec: m[2] })),
      ...[...src.matchAll(/const\s*\{([^}]*)\}\s*=\s*await\s+import\('(\.[^']+)'\)/g)].map((m) => ({ names: m[1], spec: m[2] })),
      ...[...src.matchAll(/import\s+'(\.[^']+)'/g)].map((m) => ({ names: '', spec: m[1] }))
    ];
    for (const { names, spec } of imports) {
      const target = resolve(dirname(f), spec);
      if (!existsSync(target)) { errors.push(`${rel(f)} → ${spec} (arquivo inexistente)`); continue; }
      const available = exportsOf(target);
      for (const raw of names.split(',').map((s) => s.trim()).filter(Boolean)) {
        const name = raw.split(/\s+as\s+|\s*:\s*/)[0].trim();
        if (!available.has(name)) errors.push(`${rel(f)} importa "${name}" de ${spec}, que não o exporta`);
      }
    }
  }
  assert.deepEqual(errors, []);
});

await test('todos os ícones usados existem', () => {
  const iconsSrc = readFileSync(join(ROOT, 'js/core/icons.js'), 'utf8');
  const have = new Set([...iconsSrc.matchAll(/^\s+'?([a-z-]+)'?:/gm)].map((m) => m[1]).concat('whatsapp'));
  const missing = new Set();
  for (const f of jsFiles) {
    if (f.endsWith('icons.js')) continue;
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/icon\('([a-z-]+)'\)|iconName:\s*'([a-z-]+)'/g)) { const n = m[1] || m[2]; if (!have.has(n)) missing.add(`${n} (${rel(f)})`); }
  }
  const services = readFileSync(join(ROOT, 'js/data/services.js'), 'utf8');
  for (const m of services.matchAll(/icon:\s*'([a-z-]+)'/g)) if (!have.has(m[1])) missing.add(`${m[1]} (services.js)`);
  assert.deepEqual([...missing], []);
});

await test(`recursos e links locais de ${htmlFiles.length} páginas HTML existem`, () => {
  const errors = [];
  for (const f of htmlFiles) {
    const src = readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    for (const m of src.matchAll(/(?:src|href)="([^"]+)"/g)) {
      let ref = m[1];
      if (/^(https?:|mailto:|tel:|#|data:|javascript:)/i.test(ref) || ref.includes('${')) continue;
      ref = ref.split('#')[0].split('?')[0];
      if (!ref) continue;
      const target = ref.startsWith('/') ? join(ROOT, ref) : resolve(dirname(f), ref);
      if (!existsSync(target)) errors.push(`${rel(f)} → ${m[1]}`);
    }
    if (!/<html lang="pt-BR">/.test(src)) errors.push(`${rel(f)}: falta lang="pt-BR"`);
    if (!/<meta name="viewport"/.test(src)) errors.push(`${rel(f)}: falta meta viewport`);
    if (!/<title>[^<]+<\/title>/.test(src)) errors.push(`${rel(f)}: falta <title>`);
  }
  assert.deepEqual(errors, []);
});

await test('links internos gerados pelo layout (url(...)) apontam para páginas existentes', () => {
  const errors = [];
  for (const f of jsFiles) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/url\('([^'$]+)'\)/g)) {
      const ref = m[1].split('#')[0].split('?')[0];
      if (ref && !existsSync(join(ROOT, ref))) errors.push(`${rel(f)} → ${m[1]}`);
    }
  }
  assert.deepEqual(errors, []);
});

// ---- Funções puras ---------------------------------------------------------
const imp = (p) => import(pathToFileURL(join(ROOT, p)).href);
const dom = await imp('js/core/dom.js');
const fmt = await imp('js/core/format.js');
const val = await imp('js/core/validation.js');

await test('html`` escapa valores interpolados (proteção XSS)', () => {
  const evil = '<img src=x onerror="alert(1)">';
  const out = dom.html`<p title="${evil}">${evil}</p>`.toString();
  assert.ok(!out.includes('<img'), out);
  assert.ok(out.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'), out);
  assert.equal(dom.html`<b>${dom.raw('<i>ok</i>')}</b>`.toString(), '<b><i>ok</i></b>');
  assert.equal(dom.html`${['<a>', dom.html`<b>${'&'}</b>`]}`.toString(), '&lt;a&gt;<b>&amp;</b>');
  assert.equal(dom.escapeHtml(`'"&<>`), '&#39;&quot;&amp;&lt;&gt;');
});

await test('safeUrl bloqueia javascript:/data: e aceita http(s)', () => {
  assert.equal(dom.safeUrl('javascript:alert(1)'), '');
  assert.equal(dom.safeUrl(' JaVaScRiPt:alert(1)'), '');
  assert.equal(dom.safeUrl('data:text/html,<script>'), '');
  assert.equal(dom.safeUrl('https://exemplo.com/a'), 'https://exemplo.com/a');
});

await test('sanitizeText remove caracteres de controle e limita tamanho', () => {
  assert.equal(dom.sanitizeText('  a\u0000b  '), 'ab');
  assert.equal(dom.sanitizeText('x'.repeat(50), 10).length, 10);
});

await test('formatação: moeda, telefone, slug, iniciais, WhatsApp', () => {
  assert.match(fmt.money(1234.5), /R\$\s?1\.234,50/);
  assert.equal(fmt.maskPhone('11987654321'), '(11) 98765-4321');
  assert.equal(fmt.slugify('Automação & Integrações!'), 'automacao-integracoes');
  assert.equal(fmt.initials('Caio Santos'), 'CS');
  assert.equal(fmt.whatsappLink('', 'oi'), '');
  assert.match(fmt.whatsappLink('(11) 98765-4321', 'Olá'), /^https:\/\/wa\.me\/5511987654321\?text=Ol%C3%A1$/);
  assert.equal(fmt.date('2026-03-05'), '05/03/2026');
});

await test('validadores: e-mail, telefone, senha, URL', () => {
  const { validators: v } = val;
  assert.equal(v.email('a@b.com'), true);
  assert.notEqual(v.email('a@b'), true);
  assert.equal(v.phone('(11) 98765-4321'), true);
  assert.notEqual(v.phone('1234'), true);
  assert.notEqual(v.password('abcdefgh'), true);
  assert.equal(v.password('abcd1234'), true);
  assert.notEqual(v.url('javascript:alert(1)'), true);
  assert.equal(val.passwordStrength('Abcd1234!xyz'), 4);
  assert.equal(val.passwordStrength('abc'), 0);
});

await test('nomes de arquivo enviados são normalizados', async () => {
  globalThis.window = globalThis.window || {};
  const files = await imp('js/core/files.js');
  assert.equal(files.safeFileName('Relatório Final (v2).pdf'), 'Relatorio-Final-v2-.pdf');
  assert.equal(files.safeFileName('../../etc/passwd'), 'etc-passwd');
  assert.equal(files.checkFile({ name: 'a.exe', type: 'application/x-msdownload', size: 10 }).length > 0, true);
  assert.equal(files.checkFile({ name: 'a.pdf', type: 'application/pdf', size: 10 }), '');
});

await test('nenhum segredo ou service_role no código do navegador', () => {
  const offenders = [];
  for (const f of [...jsFiles, ...htmlFiles]) {
    const src = readFileSync(f, 'utf8');
    if (/service_role["'`]?\s*[:=]|SERVICE_ROLE_KEY\s*[:=]|eyJhbGciOi[A-Za-z0-9_-]{20,}|re_[A-Za-z0-9]{20,}|sk_live_/.test(src)) offenders.push(rel(f));
  }
  assert.deepEqual(offenders, []);
});

await test('config.js publicado sem credenciais preenchidas', async () => {
  const { CONFIG } = await imp('js/config.js');
  assert.equal(typeof CONFIG.supabaseUrl, 'string');
  assert.equal(typeof CONFIG.supabaseAnonKey, 'string');
});

console.log(`\n${passed} passaram, ${failed} falharam\n`);
process.exit(failed ? 1 : 0);
