/**
 * MOCK DE TESTES — NÃO É USADO EM PRODUÇÃO.
 * Implementa em memória a parte da API do supabase-js usada pelo projeto, para
 * exercitar a interface do portal e do painel sem um projeto Supabase real.
 * Ativado apenas pelo servidor de desenvolvimento com MOCK=1 (veja tools/serve.mjs).
 * As regras de segurança (RLS, triggers) NÃO são simuladas aqui — elas são testadas
 * em tests/database.test.mjs contra o PostgreSQL real (PGlite).
 *
 * Perfil logado: ?mock_role=admin|staff|client|none (guardado em sessionStorage).
 */
import { SERVICES } from '/js/data/services.js';

const KEY = 'caiosystem-mock-db';
const roleParam = new URLSearchParams(location.search).get('mock_role');
if (roleParam) sessionStorage.setItem('mock_role', roleParam);
const ROLE = sessionStorage.getItem('mock_role') || 'admin';

const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const dateOnly = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const IDS = { admin: '00000000-0000-4000-8000-000000000001', staff: '00000000-0000-4000-8000-000000000002', client: '00000000-0000-4000-8000-000000000003' };

function seed() {
  const clientId = uuid(), leadId = uuid(), propId = uuid(), projId = uuid(), st1 = uuid(), st2 = uuid(), st3 = uuid();
  const services = SERVICES.map((s, i) => ({ id: uuid(), ...s, sort_order: i + 1, is_active: true, created_at: daysAgo(30), updated_at: daysAgo(30) }));
  return {
    profiles: [
      { id: IDS.admin, email: 'admin@teste.local', full_name: 'Admin Teste', phone: null, company: null, role: 'admin', is_blocked: false, created_at: daysAgo(60) },
      { id: IDS.staff, email: 'equipe@teste.local', full_name: 'Equipe Teste', phone: null, company: null, role: 'staff', is_blocked: false, created_at: daysAgo(40) },
      { id: IDS.client, email: 'cliente@teste.local', full_name: 'Cliente Teste', phone: '11999990000', company: 'Empresa Teste', role: 'client', is_blocked: false, created_at: daysAgo(20) }
    ],
    clients: [{ id: clientId, profile_id: IDS.client, name: 'Cliente Teste', email: 'cliente@teste.local', phone: '11999990000', company: 'Empresa Teste', document: null, segment: 'Serviços', city: null, state: null, notes: null, status: 'active', created_at: daysAgo(20), updated_at: daysAgo(20) }],
    services,
    leads: [
      { id: leadId, protocol: 'CS-2026-000001', source: 'orcamento', full_name: 'Cliente Teste', email: 'cliente@teste.local', phone: '11999990000', company: 'Empresa Teste', segment: 'Serviços', service_id: services[0].id, service_name: services[0].title, subject: null, problem_description: 'Controle manual em planilhas gera retrabalho.', project_goal: 'Centralizar processos', desired_features: 'Cadastro, relatórios', budget_range: 'R$ 10 mil a R$ 25 mil', deadline: '1 a 3 meses', status: 'proposal_sent', priority: 'high', score: 80, client_id: clientId, profile_id: IDS.client, assigned_to: IDS.admin, upload_token: uuid(), consent: true, created_at: daysAgo(15), updated_at: daysAgo(10) },
      { id: uuid(), protocol: 'CS-2026-000002', source: 'contato', full_name: 'Visitante Teste', email: 'visitante@teste.local', phone: null, company: null, segment: null, service_id: null, service_name: null, subject: 'Dúvida sobre integração', problem_description: 'Quero integrar meu ERP com a loja virtual.', project_goal: null, desired_features: null, budget_range: null, deadline: null, status: 'new', priority: 'medium', score: null, client_id: null, profile_id: null, assigned_to: null, upload_token: uuid(), consent: true, created_at: daysAgo(1), updated_at: daysAgo(1) }
    ],
    lead_status_history: [], lead_interactions: [],
    proposals: [{ id: propId, number: 'PRP-2026-0001', client_id: clientId, lead_id: leadId, title: 'Sistema de gestão interna', summary: 'Sistema web para centralizar cadastros e relatórios.', scope: 'Módulos de cadastro, relatórios e permissões.', payment_terms: '50% na aprovação, 50% na entrega.', conditions: 'Suporte de 30 dias incluso.', delivery_days: 60, valid_until: dateOnly(20), subtotal: 18000, discount: 1000, total: 17000, status: 'sent', sent_at: daysAgo(9), viewed_at: null, responded_at: null, client_response_note: null, created_by: IDS.admin, created_at: daysAgo(10), updated_at: daysAgo(9) }],
    proposal_items: [
      { id: uuid(), proposal_id: propId, description: 'Desenvolvimento do sistema', service_id: null, quantity: 1, unit_price: 15000, total: 15000, sort_order: 1 },
      { id: uuid(), proposal_id: propId, description: 'Relatórios', service_id: null, quantity: 1, unit_price: 3000, total: 3000, sort_order: 2 }
    ],
    proposal_events: [{ id: 1, proposal_id: propId, action: 'sent', note: null, actor_id: IDS.admin, created_at: daysAgo(9) }],
    projects: [{ id: projId, client_id: clientId, proposal_id: null, name: 'Portal de atendimento', description: 'Portal para clientes acompanharem chamados.', status: 'in_progress', progress: 40, start_date: dateOnly(-30), due_date: dateOnly(30), completed_at: null, created_by: IDS.admin, created_at: daysAgo(30), updated_at: daysAgo(2) }],
    project_stages: [
      { id: st1, project_id: projId, name: 'Levantamento', description: null, status: 'done', sort_order: 1, due_date: dateOnly(-20), completed_at: daysAgo(20), created_at: daysAgo(30) },
      { id: st2, project_id: projId, name: 'Desenvolvimento', description: 'Telas e regras', status: 'in_progress', sort_order: 2, due_date: dateOnly(10), completed_at: null, created_at: daysAgo(30) },
      { id: st3, project_id: projId, name: 'Entrega', description: null, status: 'pending', sort_order: 3, due_date: dateOnly(30), completed_at: null, created_at: daysAgo(30) }
    ],
    project_tasks: [{ id: uuid(), project_id: projId, stage_id: st2, title: 'Tela de chamados', description: null, status: 'doing', due_date: dateOnly(5), assigned_to: null, is_visible_to_client: true, created_by: IDS.admin, created_at: daysAgo(5) }],
    project_updates: [{ id: uuid(), project_id: projId, title: 'Levantamento concluído', content: 'Requisitos validados com o cliente.', is_internal: false, created_by: IDS.admin, created_at: daysAgo(20) }],
    messages: [
      { id: uuid(), client_id: clientId, project_id: null, sender_id: IDS.client, from_staff: false, body: 'Olá! Quando teremos a próxima entrega?', read_at: null, created_at: daysAgo(1) },
      { id: uuid(), client_id: clientId, project_id: null, sender_id: IDS.admin, from_staff: true, body: 'Olá! Prevista para a próxima semana.', read_at: null, created_at: daysAgo(0.5) }
    ],
    notifications: [{ id: uuid(), user_id: IDS.admin, type: 'lead', title: 'Nova solicitação', body: 'CS-2026-000002', link: '#leads', read_at: null, created_at: daysAgo(1) }, { id: uuid(), user_id: IDS.client, type: 'proposal', title: 'Nova proposta', body: 'PRP-2026-0001', link: '#propostas', read_at: null, created_at: daysAgo(9) }],
    attachments: [], portfolio: [], portfolio_images: [], testimonials: [],
    activity_logs: [{ id: 1, actor_id: IDS.admin, action: 'update', entity_type: 'leads', entity_id: leadId, details: { changed: ['status'] }, created_at: daysAgo(10) }]
  };
}

let DB;
try { DB = JSON.parse(sessionStorage.getItem(KEY)) || seed(); } catch { DB = seed(); }
const save = () => sessionStorage.setItem(KEY, JSON.stringify(DB));
save();

const SINGULAR = { clients: 'client', proposals: 'proposal', projects: 'project', leads: 'lead', services: 'service', profiles: 'profile', portfolio: 'portfolio', project_stages: 'stage' };

/* ---------------- select parser + embeds ---------------- */
function splitTop(str) {
  const out = []; let depth = 0, cur = '';
  for (const ch of str) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function project(table, row, sel) {
  const fields = splitTop(sel || '*');
  const out = {};
  for (const f of fields) {
    const m = f.match(/^(?:([a-z_]+):)?([a-z_]+)\((.*)\)$/s);
    if (!m) { if (f === '*') Object.assign(out, row); else out[f] = row[f]; continue; }
    const [, alias, name, inner] = m;
    if (alias) { // alias:fkcol(...)  → tabela = alias
      const target = DB[alias].find((r) => r.id === row[name]);
      out[alias] = target ? project(alias, target, inner) : null;
      continue;
    }
    const fk = `${SINGULAR[name] || name}_id`;
    if (fk in row) {
      const target = DB[name]?.find((r) => r.id === row[fk]);
      out[name] = target ? project(name, target, inner) : null;
    } else {
      const back = `${SINGULAR[table] || table}_id`;
      out[name] = (DB[name] || []).filter((r) => r[back] === row.id).map((r) => project(name, r, inner));
    }
  }
  return out;
}

/* ---------------- query builder ---------------- */
const like = (pattern, v) => new RegExp(`^${String(pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`, 'i').test(String(v ?? ''));

class Query {
  constructor(table) { Object.assign(this, { table, op: 'select', sel: '*', filters: [], orders: [], lim: null, rng: null, one: null, opts: {}, payload: null, returning: false }); }
  select(sel = '*', opts = {}) { if (this.op === 'select') { this.sel = sel; this.opts = opts; } else { this.returning = true; this.sel = sel; } return this; }
  insert(p) { this.op = 'insert'; this.payload = p; return this; }
  update(p) { this.op = 'update'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(c, v) { this.filters.push((r) => r[c] === v); return this; }
  neq(c, v) { this.filters.push((r) => r[c] !== v); return this; }
  in(c, arr) { this.filters.push((r) => arr.includes(r[c])); return this; }
  is(c, v) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  ilike(c, p) { this.filters.push((r) => like(p, r[c])); return this; }
  or(expr) {
    const parts = expr.split(',').map((p) => p.split('.')).map(([c, op, ...v]) => ({ c, op, v: v.join('.') }));
    this.filters.push((r) => parts.some(({ c, op, v }) => (op === 'ilike' ? like(v, r[c]) : String(r[c]) === v)));
    return this;
  }
  order(c, { ascending = true } = {}) { this.orders.push([c, ascending]); return this; }
  limit(n) { this.lim = n; return this; }
  range(a, b) { this.rng = [a, b]; return this; }
  single() { this.one = 'single'; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }
  then(res, rej) { return Promise.resolve().then(() => this.run()).then(res, rej); }

  run() {
    const table = DB[this.table];
    if (!table) return { data: null, error: { message: `Tabela ${this.table} inexistente no mock` } };
    const match = (r) => this.filters.every((f) => f(r));
    let rows;
    if (this.op === 'insert') {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((p) => defaults(this.table, { ...p }));
      table.push(...list); rows = list; afterInsert(this.table, list);
    } else if (this.op === 'update') {
      rows = table.filter(match);
      rows.forEach((r) => Object.assign(r, this.payload, 'updated_at' in r ? { updated_at: now() } : {}));
      afterUpdate(this.table, rows);
    } else if (this.op === 'delete') {
      rows = table.filter(match);
      DB[this.table] = table.filter((r) => !match(r));
    } else rows = table.filter(match);
    if (this.op !== 'select') { save(); if (!this.returning) return { data: null, error: null }; }

    rows = [...rows];
    for (const [c, asc] of [...this.orders].reverse()) rows.sort((a, b) => ((a[c] ?? '') > (b[c] ?? '') ? 1 : (a[c] ?? '') < (b[c] ?? '') ? -1 : 0) * (asc ? 1 : -1));
    const count = rows.length;
    if (this.rng) rows = rows.slice(this.rng[0], this.rng[1] + 1);
    if (this.lim) rows = rows.slice(0, this.lim);
    if (this.opts.head) return { data: null, count, error: null };
    const data = rows.map((r) => project(this.table, r, this.sel));
    if (this.one) {
      if (this.one === 'single' && data.length !== 1) return { data: null, error: { message: 'Nenhum ou vários registros', code: 'PGRST116' } };
      return { data: data[0] ?? null, error: null, count };
    }
    return { data, error: null, count };
  }
}

function defaults(table, row) {
  row.id ??= uuid();
  row.created_at ??= now();
  if (['clients', 'leads', 'proposals', 'projects', 'services', 'portfolio', 'project_tasks'].includes(table)) row.updated_at ??= now();
  if (table === 'proposals') {
    row.number ??= `PRP-2026-${String(DB.proposals.length + 1).padStart(4, '0')}`;
    Object.assign(row, { subtotal: 0, discount: row.discount ?? 0, total: 0, status: row.status ?? 'draft' });
  }
  if (table === 'proposal_items') row.total = Number(row.quantity || 0) * Number(row.unit_price || 0);
  if (table === 'messages') { row.sender_id = session?.user.id; row.from_staff = ROLE !== 'client'; row.read_at = null; }
  if (table === 'projects') { row.progress ??= 0; row.status ??= 'planning'; }
  if (table === 'project_stages') row.status ??= 'pending';
  if (table === 'project_tasks') { row.status ??= 'todo'; row.is_visible_to_client ??= false; }
  if (table === 'services') { row.problems ??= []; row.benefits ??= []; row.technologies ??= []; }
  if (table === 'portfolio') { row.technologies ??= []; }
  if (table === 'activity_logs') row.id = DB.activity_logs.length + 1;
  return row;
}
function recalc(proposalId) {
  const p = DB.proposals.find((x) => x.id === proposalId);
  if (!p) return;
  p.subtotal = DB.proposal_items.filter((i) => i.proposal_id === proposalId).reduce((s, i) => s + Number(i.total), 0);
  p.total = Math.max(0, p.subtotal - Number(p.discount || 0));
}
function afterInsert(table, rows) {
  rows.forEach((r) => {
    if (table === 'proposal_items') recalc(r.proposal_id);
    if (table === 'messages') emit('messages', r);
  });
}
function afterUpdate(table, rows) {
  rows.forEach((r) => {
    if (table === 'proposal_items') { r.total = Number(r.quantity) * Number(r.unit_price); recalc(r.proposal_id); }
    if (table === 'proposals') { recalc(r.id); if (r.status === 'sent' && !r.sent_at) r.sent_at = now(); }
  });
}

/* ---------------- realtime ---------------- */
const listeners = [];
function emit(table, row) { setTimeout(() => listeners.filter((l) => l.table === table).forEach((l) => l.cb({ new: row })), 50); }
const channel = () => {
  const ch = {
    on(_type, cfg, cb) { listeners.push({ table: cfg.table, cb }); return ch; },
    subscribe() { return ch; }
  };
  return ch;
};

/* ---------------- RPCs ---------------- */
const clientIdOf = (uid) => DB.clients.find((c) => c.profile_id === uid)?.id ?? null;
function rpc(name, args = {}) {
  const uid = session?.user.id;
  const ok = (data) => Promise.resolve({ data, error: null });
  switch (name) {
    case 'current_client_id': return ok(clientIdOf(uid));
    case 'client_list_requests': return ok(DB.leads.filter((l) => l.client_id === clientIdOf(uid) || l.profile_id === uid).map(({ id, protocol, source, service_name, subject, status, created_at }) => ({ id, protocol, source, service_name, subject, status, created_at })));
    case 'mark_messages_read': DB.messages.filter((m) => m.client_id === args.p_client_id && m.from_staff === (ROLE === 'client') && !m.read_at).forEach((m) => { m.read_at = now(); }); save(); return ok(null);
    case 'mark_notifications_read': DB.notifications.filter((n) => n.user_id === uid && (!args.p_ids || args.p_ids.includes(n.id))).forEach((n) => { n.read_at = now(); }); save(); return ok(null);
    case 'mark_proposal_viewed': { const p = DB.proposals.find((x) => x.id === args.p_proposal_id); if (p && p.status === 'sent') { p.status = 'viewed'; p.viewed_at = now(); save(); } return ok(null); }
    case 'respond_proposal': {
      const p = DB.proposals.find((x) => x.id === args.p_proposal_id);
      const map = { approve: 'approved', reject: 'rejected', changes: 'changes_requested' };
      Object.assign(p, { status: map[args.p_action], responded_at: now(), client_response_note: args.p_note || null });
      DB.proposal_events.push({ id: DB.proposal_events.length + 1, proposal_id: p.id, action: map[args.p_action], note: args.p_note || null, actor_id: uid, created_at: now() });
      save(); return ok(p.status);
    }
    case 'submit_lead': {
      const n = DB.leads.length + 1;
      const lead = defaults('leads', { ...args.p_data, protocol: `CS-2026-${String(n).padStart(6, '0')}`, status: 'new', priority: 'medium', upload_token: uuid() });
      DB.leads.push(lead); save();
      return ok({ id: lead.id, protocol: lead.protocol, upload_token: lead.upload_token });
    }
    case 'register_lead_attachment': return ok(uuid());
    case 'track_lead': { const l = DB.leads.find((x) => x.protocol === args.p_protocol && x.email === String(args.p_email).toLowerCase()); return ok(l ? { protocol: l.protocol, status: l.status, created_at: l.created_at, service_name: l.service_name, subject: l.subject, history: [] } : null); }
    case 'admin_dashboard_stats': {
      const P = DB.proposals;
      const approved = P.filter((p) => p.status === 'approved');
      return ok({
        clients_total: DB.clients.length, leads_total: DB.leads.length,
        leads_pending: DB.leads.filter((l) => ['new', 'in_review'].includes(l.status)).length,
        proposals_total: P.filter((p) => p.status !== 'draft').length,
        proposals_sent: P.filter((p) => ['sent', 'viewed'].includes(p.status)).length,
        proposals_approved: approved.length,
        projects_active: DB.projects.filter((p) => ['planning', 'in_progress', 'review'].includes(p.status)).length,
        projects_completed: DB.projects.filter((p) => p.status === 'completed').length,
        revenue_approved: approved.reduce((s, p) => s + p.total, 0), revenue_month: 0,
        revenue_pipeline: P.filter((p) => ['sent', 'viewed', 'changes_requested'].includes(p.status)).reduce((s, p) => s + p.total, 0),
        leads_by_month: [{ month: new Date().toISOString().slice(0, 7), total: DB.leads.length }],
        revenue_by_month: [], leads_by_status: DB.leads.reduce((a, l) => ({ ...a, [l.status]: (a[l.status] || 0) + 1 }), {}),
        leads_by_service: [{ service: 'Sistemas personalizados', total: 1 }]
      });
    }
    default: return Promise.resolve({ data: null, error: { message: `RPC ${name} não simulada` } });
  }
}

/* ---------------- auth / storage / functions ---------------- */
let session = ROLE === 'none' ? null : { access_token: 'mock', user: { id: IDS[ROLE], email: DB.profiles.find((p) => p.id === IDS[ROLE]).email } };
const authListeners = [];
const auth = {
  getSession: async () => ({ data: { session }, error: null }),
  getUser: async () => ({ data: { user: session?.user ?? null }, error: null }),
  onAuthStateChange(cb) { authListeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
  async signInWithPassword({ email }) {
    const p = DB.profiles.find((x) => x.email === email);
    if (!p) return { data: null, error: { message: 'Invalid login credentials' } };
    session = { access_token: 'mock', user: { id: p.id, email } };
    sessionStorage.setItem('mock_role', p.role);
    return { data: { session, user: session.user }, error: null };
  },
  async signOut() { session = null; sessionStorage.setItem('mock_role', 'none'); authListeners.forEach((cb) => cb('SIGNED_OUT', null)); return { error: null }; },
  async signUp() { return { data: { user: { id: uuid() }, session: null }, error: null }; },
  async resetPasswordForEmail() { return { data: {}, error: null }; },
  async updateUser() { return { data: { user: session?.user }, error: null }; }
};
const storage = {
  from: (bucket) => ({
    upload: async (path) => ({ data: { path }, error: null }),
    createSignedUrl: async () => ({ data: { signedUrl: 'about:blank' }, error: null }),
    getPublicUrl: (path) => ({ data: { publicUrl: `/assets/images/og-caiosystem.jpg?${bucket}/${path}` } }),
    remove: async () => ({ data: [], error: null })
  })
};
const functions = {
  invoke: async () => ({ data: null, error: Object.assign(new Error('Failed to send a request to the Edge Function'), { name: 'FunctionsFetchError' }) })
};

export function createClient() {
  return { from: (t) => new Query(t), rpc, channel, removeChannel() {}, auth, storage, functions };
}
