// Gera database/seed.sql a partir de js/data/services.js
// Uso: node tools/generate-seed.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { SERVICES } = await import(pathToFileURL(join(root, 'js/data/services.js')).href);

const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const arr = (a) => `array[${a.map(q).join(', ')}]::text[]`;

const rows = SERVICES.map((s) => `  (${[
  q(s.slug), q(s.title), q(s.category), q(s.icon), q(s.short_description), q(s.description),
  arr(s.problems), arr(s.benefits), q(s.audience), arr(s.technologies), s.sort_order
].join(',\n   ')})`).join(',\n');

const sql = `-- =====================================================================
--  CAIOSYSTEM — dados iniciais (serviços)
--  Gerado automaticamente por tools/generate-seed.mjs a partir de js/data/services.js
--  Execute depois de schema.sql. Pode ser executado novamente com segurança.
-- =====================================================================
insert into public.services
  (slug, title, category, icon, short_description, description, problems, benefits, audience, technologies, sort_order)
values
${rows}
on conflict (slug) do update set
  title = excluded.title,
  category = excluded.category,
  icon = excluded.icon,
  short_description = excluded.short_description,
  description = excluded.description,
  problems = excluded.problems,
  benefits = excluded.benefits,
  audience = excluded.audience,
  technologies = excluded.technologies,
  sort_order = excluded.sort_order;
`;

writeFileSync(join(root, 'database/seed.sql'), sql, 'utf8');
console.log(`seed.sql gerado com ${SERVICES.length} serviços.`);
