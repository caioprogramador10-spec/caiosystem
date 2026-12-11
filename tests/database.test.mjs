/**
 * Testes do banco de dados (schema.sql + seed.sql) com PostgreSQL real
 * rodando em memória (PGlite / WebAssembly).
 *
 * Como o PGlite não é o Supabase, este arquivo cria um "ambiente Supabase
 * mínimo": papéis anon/authenticated/service_role, schema auth com
 * auth.users e auth.uid(), schema storage com buckets/objects e um
 * substituto para pgcrypto.digest. O objetivo é validar:
 *   - que o SQL executa sem erros;
 *   - as regras de RLS e as funções de segurança.
 *
 * Uso: npm install && npm run test:db
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = readFileSync(join(root, 'database/schema.sql'), 'utf8')
  // pgcrypto não existe no PGlite: substituímos por uma função equivalente (sha256 nativo).
  .replace(
    'create extension if not exists pgcrypto with schema extensions;',
    () => `create or replace function extensions.digest(data text, alg text) returns bytea
       language sql immutable as $$ select sha256(convert_to(data, 'UTF8')) $$;`
  );
const seed = readFileSync(join(root, 'database/seed.sql'), 'utf8');

const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  email_confirmed_at timestamptz
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

const db = new PGlite();
let passed = 0;
const results = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
    results.push(`  ✔ ${name}`);
  } catch (err) {
    results.push(`  ✘ ${name}\n      ${err.message}`);
    process.exitCode = 1;
  }
}

/** Executa SQL como um papel/usuário específico, numa transação revertida ou confirmada. */
async function as(role, uid, sql, params = [], { commit = true } = {}) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid || '']);
    await tx.exec(`set local role ${role}`);
    const res = await tx.query(sql, params);
    if (!commit) await tx.rollback();
    return res.rows;
  });
}
async function expectError(promise, pattern) {
  try {
    await promise;
  } catch (err) {
    if (pattern && !pattern.test(err.message)) throw new Error(`Erro inesperado: ${err.message}`);
    return;
  }
  throw new Error('Era esperado um erro, mas a operação foi permitida.');
}
async function createUser(email, name, confirmed = true) {
  const r = await db.query(
    `insert into auth.users (email, raw_user_meta_data, email_confirmed_at)
     values ($1, $2, ${confirmed ? 'now()' : 'null'}) returning id`,
    [email, JSON.stringify({ full_name: name, role: 'admin' /* tentativa de escalar via metadados */ })]
  );
  return r.rows[0].id;
}

await db.exec(SUPABASE_STUB);

await test('schema.sql executa sem erros', async () => { await db.exec(schema); });
await test('seed.sql executa sem erros e é idempotente', async () => {
  await db.exec(seed);
  await db.exec(seed);
  const r = await db.query('select count(*)::int n from public.services');
  assert.equal(r.rows[0].n, 12);
});
await test('RLS está habilitado em todas as tabelas do schema public', async () => {
  const r = await db.query(`select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
                             where n.nspname='public' and c.relkind='r' and not c.relrowsecurity`);
  assert.deepEqual(r.rows, []);
});

const admin = await createUser('admin@empresa-teste.dev', 'Admin Teste');
const staff = await createUser('equipe@empresa-teste.dev', 'Equipe Teste');
const cli1 = await createUser('cliente1@empresa-teste.dev', 'Cliente Um', false);
const cli2 = await createUser('cliente2@empresa-teste.dev', 'Cliente Dois');

await test('cadastro sempre cria perfil com papel "client" (metadados ignorados)', async () => {
  const r = await db.query(`select role from public.profiles where id = $1`, [admin]);
  assert.equal(r.rows[0].role, 'client');
});
await test('promoção do primeiro admin pelo SQL Editor (contexto de sistema)', async () => {
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  await db.query(`update public.profiles set role = 'staff' where id = $1`, [staff]);
  const r = await db.query(`select role from public.profiles where id = $1`, [admin]);
  assert.equal(r.rows[0].role, 'admin');
});
await test('usuário NÃO consegue se promover a admin', async () => {
  await expectError(as('authenticated', cli2, `update public.profiles set role='admin' where id=$1`, [cli2]), /administradores/);
});
await test('usuário consegue editar seu nome e telefone', async () => {
  await as('authenticated', cli2, `update public.profiles set full_name='Cliente 2 Atualizado', phone='11999990000' where id=$1`, [cli2]);
  const r = await db.query(`select full_name from public.profiles where id=$1`, [cli2]);
  assert.equal(r.rows[0].full_name, 'Cliente 2 Atualizado');
});
await test('staff não consegue alterar funções de outros usuários nem a própria', async () => {
  const rows = await as('authenticated', staff, `update public.profiles set role='admin' where id=$1 returning id`, [cli2]);
  assert.equal(rows.length, 0); // bloqueado pela RLS (staff não edita perfis de terceiros)
  await expectError(as('authenticated', staff, `update public.profiles set role='admin' where id=$1`, [staff]), /administradores/);
});
await test('admin não consegue alterar a própria função/bloqueio', async () => {
  await expectError(as('authenticated', admin, `update public.profiles set is_blocked=true where id=$1`, [admin]), /própria/);
});
await test('cliente não lê perfis de outros usuários', async () => {
  const rows = await as('authenticated', cli2, `select id from public.profiles`);
  assert.deepEqual(rows.map((r) => r.id), [cli2]);
});
await test('e-mail não confirmado não gera vínculo de cliente; confirmação gera', async () => {
  let r = await db.query(`select count(*)::int n from public.clients where profile_id=$1`, [cli1]);
  assert.equal(r.rows[0].n, 0);
  await db.query(`update auth.users set email_confirmed_at = now() where id=$1`, [cli1]);
  r = await db.query(`select count(*)::int n from public.clients where profile_id=$1`, [cli1]);
  assert.equal(r.rows[0].n, 1);
});

let lead;
await test('visitante envia orçamento via submit_lead e recebe protocolo', async () => {
  const svc = (await db.query(`select id from public.services where slug='sistemas-crm'`)).rows[0].id;
  const rows = await as('anon', null, `select public.submit_lead($1::jsonb) r`, [JSON.stringify({
    source: 'orcamento', full_name: 'Visitante Teste', email: 'cliente1@empresa-teste.dev', phone: '(11) 98888-7777',
    company: 'Empresa X', service_id: svc, problem_description: 'Precisamos organizar nosso funil de vendas.',
    budget_range: 'R$ 10 mil a R$ 25 mil', consent: true, website: ''
  })]);
  lead = rows[0].r;
  assert.match(lead.protocol, /^CS-\d{4}-\d{6}$/);
});
await test('lead de e-mail de cliente existente é vinculado ao cliente', async () => {
  const r = await db.query(`select client_id from public.leads where protocol=$1`, [lead.protocol]);
  assert.ok(r.rows[0].client_id);
});
await test('honeypot preenchido é rejeitado', async () => {
  await expectError(as('anon', null, `select public.submit_lead($1::jsonb)`, [JSON.stringify({
    full_name: 'Robô', email: 'bot@spam.dev', phone: '11999999999', service_name: 'X',
    problem_description: 'spam spam spam spam', consent: true, website: 'http://spam'
  })]), /processar/);
});
await test('validação no servidor: e-mail inválido é rejeitado', async () => {
  await expectError(as('anon', null, `select public.submit_lead($1::jsonb)`, [JSON.stringify({
    full_name: 'Fulano de Tal', email: 'invalido', phone: '11999999999', service_name: 'X',
    problem_description: 'descrição suficiente', consent: true
  })]), /e-mail válido/);
});
await test('anti-spam: limite de envios por e-mail', async () => {
  const payload = { source: 'contato', full_name: 'Repetido Silva', email: 'repetido@empresa-teste.dev',
    problem_description: 'Mensagem de contato repetida.', consent: true };
  for (let i = 0; i < 3; i++) await as('anon', null, `select public.submit_lead($1::jsonb)`, [JSON.stringify(payload)]);
  await expectError(as('anon', null, `select public.submit_lead($1::jsonb)`, [JSON.stringify(payload)]), /recentes/);
});
await test('visitante NÃO lê nem insere leads diretamente', async () => {
  const rows = await as('anon', null, `select * from public.leads`);
  assert.equal(rows.length, 0);
  await expectError(as('anon', null, `insert into public.leads (full_name,email,problem_description,protocol) values ('aaa','a@a.dev','xxxxxxxxxxxx','x')`));
});
await test('acompanhamento por protocolo + e-mail', async () => {
  const rows = await as('anon', null, `select public.track_lead($1,$2) r`, [lead.protocol, 'CLIENTE1@empresa-teste.dev']);
  assert.equal(rows[0].r.status, 'new');
  const wrong = await as('anon', null, `select public.track_lead($1,$2) r`, [lead.protocol, 'outro@x.dev']);
  assert.equal(wrong[0].r, null);
});
await test('staff vê o lead e recebeu notificação', async () => {
  const rows = await as('authenticated', staff, `select id from public.leads`);
  assert.ok(rows.length >= 1);
  const n = await as('authenticated', staff, `select type from public.notifications where type='lead.created'`);
  assert.ok(n.length >= 1);
});
await test('cliente vê suas solicitações via client_list_requests (sem campos internos)', async () => {
  const rows = await as('authenticated', cli1, `select * from public.client_list_requests()`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].upload_token, undefined);
  const other = await as('authenticated', cli2, `select * from public.client_list_requests()`);
  assert.equal(other.length, 0);
});
await test('anexo: upload anônimo só com token válido', async () => {
  const okPath = `${lead.upload_token}/briefing.pdf`;
  await as('anon', null, `insert into storage.objects (bucket_id, name) values ('lead-attachments', $1)`, [okPath]);
  await expectError(as('anon', null, `insert into storage.objects (bucket_id, name) values ('lead-attachments', $1)`,
    ['00000000-0000-0000-0000-000000000000/x.pdf']));
  const r = await as('anon', null, `select public.register_lead_attachment($1,$2,'briefing.pdf','application/pdf',1000) id`, [lead.upload_token, okPath]);
  assert.ok(r[0].id);
});

let clientId1, clientId2, proposalId;
await test('staff cria proposta, itens e total é calculado', async () => {
  clientId1 = (await db.query(`select id from public.clients where profile_id=$1`, [cli1])).rows[0].id;
  clientId2 = (await db.query(`select id from public.clients where profile_id=$1`, [cli2])).rows[0].id;
  const p = await as('authenticated', staff,
    `insert into public.proposals (client_id, title, discount) values ($1, 'CRM sob medida', 500) returning id, number`, [clientId1]);
  proposalId = p[0].id;
  assert.match(p[0].number, /^PRP-\d{4}-\d{4}$/);
  await as('authenticated', staff, `insert into public.proposal_items (proposal_id, description, quantity, unit_price) values ($1,'Módulo de funil',1,8000),($1,'Integração WhatsApp',2,1500)`, [proposalId]);
  await as('authenticated', staff, `update public.proposals set discount = 500 where id=$1`, [proposalId]);
  const r = await db.query(`select subtotal::float, total::float from public.proposals where id=$1`, [proposalId]);
  assert.deepEqual(r.rows[0], { subtotal: 11000, total: 10500 });
});
await test('cliente NÃO vê proposta em rascunho', async () => {
  const rows = await as('authenticated', cli1, `select id from public.proposals`);
  assert.equal(rows.length, 0);
});
await test('proposta enviada é visível apenas para o cliente dono', async () => {
  await as('authenticated', staff, `update public.proposals set status='sent' where id=$1`, [proposalId]);
  assert.equal((await as('authenticated', cli1, `select id from public.proposals`)).length, 1);
  assert.equal((await as('authenticated', cli1, `select id from public.proposal_items`)).length, 2);
  assert.equal((await as('authenticated', cli2, `select id from public.proposals`)).length, 0);
  assert.equal((await as('authenticated', cli2, `select id from public.proposal_items`)).length, 0);
});
await test('cliente não altera proposta diretamente', async () => {
  const rows = await as('authenticated', cli1, `update public.proposals set total=1, status='approved' where id=$1 returning id`, [proposalId]);
  assert.equal(rows.length, 0);
});
await test('outro cliente não consegue responder a proposta', async () => {
  await expectError(as('authenticated', cli2, `select public.respond_proposal($1,'approve',null)`, [proposalId]), /não encontrada/);
});
await test('cliente solicita alterações, depois aprova nova versão; histórico registrado', async () => {
  await as('authenticated', cli1, `select public.mark_proposal_viewed($1)`, [proposalId]);
  await as('authenticated', cli1, `select public.respond_proposal($1,'changes','Incluir módulo de relatórios')`, [proposalId]);
  await as('authenticated', staff, `update public.proposals set status='sent' where id=$1`, [proposalId]);
  await as('authenticated', cli1, `select public.respond_proposal($1,'approve',null)`, [proposalId]);
  const ev = await as('authenticated', cli1, `select action from public.proposal_events where proposal_id=$1 order by id`, [proposalId]);
  assert.deepEqual(ev.map((e) => e.action), ['created', 'sent', 'viewed', 'changes_requested', 'sent', 'approved']);
});
await test('itens de proposta aprovada ficam bloqueados', async () => {
  await expectError(as('authenticated', staff, `update public.proposal_items set unit_price=1 where proposal_id=$1`, [proposalId]), /aprovadas/);
});

let projectId;
await test('projetos: cliente vê apenas os seus; tarefas internas e atualizações internas ocultas', async () => {
  projectId = (await as('authenticated', staff, `insert into public.projects (client_id, name, status, progress) values ($1,'CRM Empresa X','in_progress',30) returning id`, [clientId1]))[0].id;
  await as('authenticated', staff, `insert into public.projects (client_id, name) values ($1,'Projeto do Cliente 2')`, [clientId2]);
  await as('authenticated', staff, `insert into public.project_tasks (project_id, title, is_visible_to_client) values ($1,'Interna',false),($1,'Visível',true)`, [projectId]);
  await as('authenticated', staff, `insert into public.project_updates (project_id, title, content, is_internal) values ($1,'Pública','ok',false),($1,'Interna','segredo',true)`, [projectId]);
  assert.equal((await as('authenticated', cli1, `select id from public.projects`)).length, 1);
  assert.deepEqual((await as('authenticated', cli1, `select title from public.project_tasks`)).map((r) => r.title), ['Visível']);
  assert.deepEqual((await as('authenticated', cli1, `select title from public.project_updates`)).map((r) => r.title), ['Pública']);
  assert.equal((await as('authenticated', cli2, `select id from public.project_tasks`)).length, 0);
});
await test('mensagens: cliente escreve só na própria conversa; remetente não pode ser forjado', async () => {
  const m = await as('authenticated', cli1, `insert into public.messages (client_id, body, sender_id, from_staff) values ($1,'Olá equipe', $2, true) returning sender_id, from_staff`, [clientId1, admin]);
  assert.deepEqual(m[0], { sender_id: cli1, from_staff: false });
  await expectError(as('authenticated', cli1, `insert into public.messages (client_id, body) values ($1,'invasão')`, [clientId2]));
  assert.equal((await as('authenticated', cli2, `select id from public.messages`)).length, 0);
});
await test('arquivos: cliente só registra uploads na própria pasta', async () => {
  await as('authenticated', cli1, `insert into storage.objects (bucket_id,name) values ('project-files',$1)`, [`${clientId1}/uploads/doc.pdf`]);
  await expectError(as('authenticated', cli1, `insert into storage.objects (bucket_id,name) values ('project-files',$1)`, [`${clientId2}/uploads/doc.pdf`]));
  await as('authenticated', cli1, `insert into public.attachments (bucket,path,file_name,client_id) values ('project-files',$1,'doc.pdf',$2)`, [`${clientId1}/uploads/doc.pdf`, clientId1]);
  await expectError(as('authenticated', cli1, `insert into public.attachments (bucket,path,file_name,client_id) values ('project-files',$1,'doc.pdf',$2)`, [`${clientId2}/uploads/x.pdf`, clientId2]));
  assert.equal((await as('authenticated', cli1, `select id from storage.objects where bucket_id='project-files'`)).length, 1);
});
await test('notificações: cliente recebeu notificações e marca como lidas', async () => {
  const n = await as('authenticated', cli1, `select type from public.notifications`);
  assert.ok(n.some((x) => x.type === 'proposal.sent'));
  assert.ok(n.some((x) => x.type === 'project.created'));
  await as('authenticated', cli1, `select public.mark_notifications_read(null)`);
  const unread = await as('authenticated', cli1, `select id from public.notifications where read_at is null`);
  assert.equal(unread.length, 0);
});
await test('dashboard administrativo: equipe acessa, cliente é bloqueado', async () => {
  const r = await as('authenticated', admin, `select public.admin_dashboard_stats() s`);
  assert.equal(Number(r[0].s.proposals_approved), 1);
  assert.equal(Number(r[0].s.revenue_approved), 10500);
  await expectError(as('authenticated', cli1, `select public.admin_dashboard_stats()`), /Acesso negado/);
});
await test('cliente não acessa tabelas administrativas', async () => {
  for (const t of ['clients', 'leads', 'lead_interactions', 'activity_logs', 'lead_status_history']) {
    const rows = await as('authenticated', cli1, `select * from public.${t}`);
    assert.equal(rows.length, 0, `tabela ${t} vazou dados`);
  }
  await expectError(as('authenticated', cli1, `select * from public.rate_limits`));
});
await test('admin bloqueia cliente e ele perde acesso aos dados', async () => {
  await as('authenticated', admin, `update public.profiles set is_blocked=true where id=$1`, [cli1]);
  assert.equal((await as('authenticated', cli1, `select id from public.projects`)).length, 0);
  await as('authenticated', admin, `update public.profiles set is_blocked=false where id=$1`, [cli1]);
  assert.equal((await as('authenticated', cli1, `select id from public.projects`)).length, 1);
});
await test('logs de atividade registram alterações', async () => {
  const r = await as('authenticated', admin, `select count(*)::int n from public.activity_logs where entity_type='proposals'`);
  assert.ok(r[0].n >= 3);
});
await test('portfólio: público só vê itens publicados', async () => {
  await as('authenticated', staff, `insert into public.portfolio (slug,title,category,summary,is_published) values ('a','Projeto A','Web','Resumo do projeto A',true),('b','Projeto B','Web','Resumo do projeto B',false)`);
  const rows = await as('anon', null, `select slug from public.portfolio`);
  assert.deepEqual(rows.map((r) => r.slug), ['a']);
  await expectError(as('anon', null, `insert into public.portfolio (slug,title,category,summary) values ('c','Projeto C','Web','Resumo do projeto C')`));
});
await test('serviços: público lê ativos e não consegue alterar', async () => {
  await as('authenticated', admin, `update public.services set is_active=false where slug='sistemas-erp'`);
  const rows = await as('anon', null, `select slug from public.services`);
  assert.equal(rows.length, 11);
  const upd = await as('authenticated', cli2, `update public.services set title='hack' returning id`);
  assert.equal(upd.length, 0);
});

console.log(results.join('\n'));
console.log(`\n${passed}/${results.length} testes de banco aprovados.`);
