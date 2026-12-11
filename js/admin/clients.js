/** Gestão de clientes: cadastro, edição, histórico, projetos, propostas e arquivos. */
import { html, mount, $, debounce } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, skeletonLines, emptyState, openModal, confirmDialog } from '../core/ui.js';
import { date, dateTime, money, maskPhone, whatsappLink } from '../core/format.js';
import { LEAD_STATUS, PROPOSAL_STATUS, PROJECT_STATUS, SEGMENTS, badge } from '../core/status.js';
import { validate, validators as v, liveClear } from '../core/validation.js';
import { requireSupabase, friendlyError, functionError } from '../core/supabase.js';
import { absoluteUrl } from '../core/auth.js';
import { q, qCount, db } from '../core/data.js';
import { CONFIG } from '../config.js';
import { ctx, PAGE_SIZE, pagination, pageHead, searchTerm, readForm, invalidateClients } from './context.js';
import { uploadClientFileModal, filesList, bindFileActions } from './files-ui.js';

const filters = { search: '', status: '', page: 1 };

export async function viewClients(view, id, stale) {
  if (id) return viewClient(view, id, stale);
  mount(view, html`
    ${pageHead('Clientes', 'Empresas e pessoas atendidas pela CaioSystem.', html`<button class="btn btn-primary btn-sm" id="btn-new-client">${icon('plus')} Novo cliente</button>`)}
    <div class="toolbar">
      <input class="input search" type="search" id="c-search" placeholder="Buscar por nome, empresa ou e-mail" value="${filters.search}" aria-label="Buscar clientes">
      <select class="select" id="c-status" aria-label="Status"><option value="">Todos</option><option value="active" ${filters.status === 'active' ? 'selected' : ''}>Ativos</option><option value="inactive" ${filters.status === 'inactive' ? 'selected' : ''}>Inativos</option></select>
    </div>
    <div class="panel"><div id="clients-table"></div><div id="clients-pages"></div></div>`);

  const load = async () => {
    mount($('#clients-table'), skeletonLines(6));
    let query = db('clients').select('id, name, company, email, phone, status, profile_id, created_at', { count: 'exact' })
      .order('name').range((filters.page - 1) * PAGE_SIZE, filters.page * PAGE_SIZE - 1);
    const term = searchTerm(filters.search);
    if (term) query = query.or(`name.ilike.%${term}%,company.ilike.%${term}%,email.ilike.%${term}%`);
    if (filters.status) query = query.eq('status', filters.status);
    const { data, count } = await qCount(query);
    if (stale()) return;
    mount($('#clients-table'), data.length ? html`<div class="table-wrap" style="border:0"><table class="table">
      <thead><tr><th>Cliente</th><th>Contato</th><th>Portal</th><th>Status</th><th>Cadastro</th></tr></thead>
      <tbody>${data.map((c) => html`<tr class="is-clickable" data-href="#clientes/${c.id}" tabindex="0">
        <td><span class="cell-title">${c.name}</span><div class="cell-sub">${c.company || '—'}</div></td>
        <td>${c.email}<div class="cell-sub">${c.phone || ''}</div></td>
        <td>${c.profile_id ? html`<span class="badge badge-green">Com acesso</span>` : html`<span class="badge badge-gray">Sem acesso</span>`}</td>
        <td>${c.status === 'active' ? html`<span class="badge badge-blue">Ativo</span>` : html`<span class="badge badge-gray">Inativo</span>`}</td>
        <td>${date(c.created_at)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="panel-body">${emptyState({ iconName: 'users', title: 'Nenhum cliente encontrado', text: 'Cadastre um cliente ou converta um lead.' })}</div>`);
    pagination($('#clients-pages'), { page: filters.page, total: count, onChange: (p) => { filters.page = p; load(); } });
  };
  $('#clients-table').addEventListener('click', (e) => { const tr = e.target.closest('[data-href]'); if (tr) location.hash = tr.dataset.href; });
  $('#clients-table').addEventListener('keydown', (e) => { const tr = e.target.closest('[data-href]'); if (tr && e.key === 'Enter') location.hash = tr.dataset.href; });
  $('#c-search').addEventListener('input', debounce((e) => { filters.search = e.target.value; filters.page = 1; load(); }, 350));
  $('#c-status').addEventListener('change', (e) => { filters.status = e.target.value; filters.page = 1; load(); });
  $('#btn-new-client').addEventListener('click', () => clientModal(null, (c) => { location.hash = `#clientes/${c.id}`; }));
  await load();
}

/** Modal de criação/edição de cliente. */
export function clientModal(client, onSaved) {
  const c = client || {};
  const m = openModal({
    title: client ? 'Editar cliente' : 'Novo cliente',
    size: 'lg',
    body: html`<form class="form" id="client-form" novalidate>
      <div class="form-row">
        <div class="field"><label for="cf-name">Nome / razão social <span class="req">*</span></label><input class="input" id="cf-name" name="name" maxlength="120" value="${c.name || ''}"><span class="field-error"></span></div>
        <div class="field"><label for="cf-company">Empresa (nome fantasia)</label><input class="input" id="cf-company" name="company" maxlength="120" value="${c.company || ''}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="cf-email">E-mail <span class="req">*</span></label><input class="input" id="cf-email" name="email" type="email" maxlength="254" value="${c.email || ''}" ${c.profile_id ? 'readonly' : ''}><span class="field-hint">${c.profile_id ? 'Vinculado à conta do portal.' : 'Usado para vincular a conta do portal automaticamente.'}</span><span class="field-error"></span></div>
        <div class="field"><label for="cf-phone">Telefone / WhatsApp</label><input class="input" id="cf-phone" name="phone" maxlength="20" value="${c.phone ? maskPhone(c.phone) : ''}"><span class="field-error"></span></div>
      </div>
      <div class="form-row form-row-3">
        <div class="field"><label for="cf-doc">CPF/CNPJ</label><input class="input" id="cf-doc" name="document" maxlength="20" value="${c.document || ''}"></div>
        <div class="field"><label for="cf-city">Cidade</label><input class="input" id="cf-city" name="city" maxlength="80" value="${c.city || ''}"></div>
        <div class="field"><label for="cf-state">UF</label><input class="input" id="cf-state" name="state" maxlength="2" value="${c.state || ''}" style="text-transform:uppercase"></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="cf-segment">Segmento</label><select class="select" id="cf-segment" name="segment"><option value="">—</option>${SEGMENTS.map((s) => html`<option ${c.segment === s ? 'selected' : ''}>${s}</option>`)}</select></div>
        <div class="field"><label for="cf-status">Status</label><select class="select" id="cf-status" name="status"><option value="active" ${c.status !== 'inactive' ? 'selected' : ''}>Ativo</option><option value="inactive" ${c.status === 'inactive' ? 'selected' : ''}>Inativo</option></select></div>
      </div>
      <div class="field"><label for="cf-notes">Observações internas</label><textarea class="textarea" id="cf-notes" name="notes" maxlength="5000" rows="3">${c.notes || ''}</textarea><span class="field-hint">Visível apenas para a equipe.</span></div>
    </form>`,
    footer: html`<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="cf-save">Salvar</button>`
  });
  const form = $('#client-form', m.el);
  liveClear(form);
  form.phone.addEventListener('input', (e) => { e.target.value = maskPhone(e.target.value); });
  $('#cf-save', m.el).addEventListener('click', async (e) => {
    if (!validate(form, { name: [v.required, v.min(2)], email: [v.required, v.email], phone: [v.phone] })) return;
    const btn = e.currentTarget;
    setLoading(btn, true);
    try {
      const data = readForm(form);
      data.email = data.email.toLowerCase();
      if (data.state) data.state = data.state.toUpperCase();
      if (c.profile_id) delete data.email;
      const saved = client
        ? await q(db('clients').update(data).eq('id', client.id).select().single())
        : await q(db('clients').insert({ ...data, created_by: ctx.profile.id }).select().single());
      invalidateClients();
      toast.success('Cliente salvo.');
      m.close();
      onSaved?.(saved);
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });
}

async function viewClient(view, id, stale) {
  mount(view, skeletonLines(10));
  const [client, projects, proposals, leads, files] = await Promise.all([
    q(db('clients').select('*').eq('id', id).maybeSingle()),
    q(db('projects').select('id, name, status, progress, due_date').eq('client_id', id).order('created_at', { ascending: false })),
    q(db('proposals').select('id, number, title, status, total, created_at').eq('client_id', id).order('created_at', { ascending: false })),
    q(db('leads').select('id, protocol, service_name, subject, status, created_at').eq('client_id', id).order('created_at', { ascending: false })),
    q(db('attachments').select('*, projects(name)').eq('client_id', id).order('created_at', { ascending: false }))
  ]);
  if (stale()) return;
  if (!client) { mount(view, emptyState({ iconName: 'users', title: 'Cliente não encontrado', action: html`<a class="btn btn-ghost btn-sm" href="#clientes">Voltar</a>` })); return; }
  const wa = whatsappLink(client.phone);
  const approvedTotal = proposals.filter((p) => p.status === 'approved').reduce((s, p) => s + Number(p.total), 0);

  mount(view, html`
    <div><a class="back-link" href="#clientes">${icon('arrow-left')} Clientes</a>
      <div class="detail-head"><div><h2>${client.name}</h2><div class="cell-sub">${client.company || ''} ${client.document ? `· ${client.document}` : ''}</div></div>
        <div class="flex flex-wrap">
          ${client.profile_id ? html`<span class="badge badge-green">Acesso ao portal ativo</span>` : html`<button class="btn btn-ghost btn-sm" id="btn-invite">${icon('send')} Convidar para o portal</button>`}
          <a class="btn btn-ghost btn-sm" href="#mensagens/${client.id}">${icon('message')} Mensagens</a>
          ${wa ? html`<a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')} WhatsApp</a>` : ''}
          <button class="btn btn-primary btn-sm" id="btn-edit-client">${icon('edit')} Editar</button>
          ${ctx.isAdmin ? html`<button class="btn btn-danger btn-sm" id="btn-delete-client" title="Excluir cliente">${icon('trash')}</button>` : ''}
        </div></div></div>
    <div class="kpi-grid">
      <div class="kpi"><span class="label">${icon('briefcase')} Projetos</span><span class="value">${projects.length}</span></div>
      <div class="kpi"><span class="label">${icon('file-text')} Propostas</span><span class="value">${proposals.length}</span></div>
      <div class="kpi"><span class="label">${icon('target')} Solicitações</span><span class="value">${leads.length}</span></div>
      <div class="kpi accent"><span class="label">${icon('dollar')} Total aprovado</span><span class="value">${money(approvedTotal)}</span></div>
    </div>
    <div class="panel-grid">
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Projetos</h3><button class="btn btn-ghost btn-xs" data-new-project>${icon('plus')} Novo projeto</button></div>
          ${projects.length ? html`<div class="list">${projects.map((p) => html`<a class="list-item is-clickable" href="#projetos/${p.id}">${icon('briefcase')}<div class="grow"><div class="title">${p.name}</div><div class="sub">${p.progress}% · entrega ${date(p.due_date)}</div></div>${badge(PROJECT_STATUS, p.status)}</a>`)}</div>`
            : html`<div class="panel-body muted">Nenhum projeto.</div>`}</div>
        <div class="panel"><div class="panel-head"><h3>Propostas</h3><a class="btn btn-ghost btn-xs" href="#propostas/nova?client=${client.id}">${icon('plus')} Nova proposta</a></div>
          ${proposals.length ? html`<div class="list">${proposals.map((p) => html`<a class="list-item is-clickable" href="#propostas/${p.id}">${icon('file-text')}<div class="grow"><div class="title">${p.title}</div><div class="sub">${p.number} · ${date(p.created_at)}</div></div><strong>${money(p.total)}</strong>${badge(PROPOSAL_STATUS, p.status)}</a>`)}</div>`
            : html`<div class="panel-body muted">Nenhuma proposta.</div>`}</div>
        <div class="panel"><div class="panel-head"><h3>Solicitações</h3></div>
          ${leads.length ? html`<div class="list">${leads.map((l) => html`<a class="list-item is-clickable" href="#leads/${l.id}">${icon('target')}<div class="grow"><div class="title">${l.service_name || l.subject || 'Contato'}</div><div class="sub">${l.protocol} · ${dateTime(l.created_at)}</div></div>${badge(LEAD_STATUS, l.status)}</a>`)}</div>`
            : html`<div class="panel-body muted">Nenhuma solicitação vinculada.</div>`}</div>
      </div>
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Informações</h3></div><div class="panel-body"><dl class="dl" style="grid-template-columns:110px 1fr">
          <dt>E-mail</dt><dd>${client.email}</dd><dt>Telefone</dt><dd>${client.phone || '—'}</dd><dt>Segmento</dt><dd>${client.segment || '—'}</dd>
          <dt>Cidade</dt><dd>${[client.city, client.state].filter(Boolean).join('/') || '—'}</dd><dt>Status</dt><dd>${client.status === 'active' ? 'Ativo' : 'Inativo'}</dd>
          <dt>Cadastro</dt><dd>${dateTime(client.created_at)}</dd>${client.notes ? html`<dt>Observações</dt><dd>${client.notes}</dd>` : ''}
        </dl></div></div>
        <div class="panel"><div class="panel-head"><h3>Arquivos</h3><button class="btn btn-ghost btn-xs" id="btn-upload-client">${icon('upload')} Enviar</button></div>
          ${filesList(files)}</div>
      </div>
    </div>`);

  $('#btn-edit-client').addEventListener('click', () => clientModal(client, () => ctx.router.render()));
  $('#btn-upload-client').addEventListener('click', () => uploadClientFileModal({ clientId: client.id, projects, onDone: () => ctx.router.render() }));
  bindFileActions(view, () => ctx.router.render());
  view.querySelector('[data-new-project]')?.addEventListener('click', async () => {
    const { projectModal } = await import('./projects.js');
    projectModal(null, { clientId: client.id }, (p) => { location.hash = `#projetos/${p.id}`; });
  });

  $('#btn-invite')?.addEventListener('click', async (e) => {
    const ok = await confirmDialog({ title: 'Convidar para o portal', message: `Enviar convite de acesso para ${client.email}? O cliente receberá um e-mail para definir a senha.` , confirmText: 'Enviar convite' });
    if (!ok) return;
    const btn = e.target.closest('button');
    setLoading(btn, true);
    try {
      const sb = requireSupabase();
      const { data, error } = await sb.functions.invoke(CONFIG.functions.adminUsers, {
        body: { action: 'invite', email: client.email, full_name: client.name, redirect_to: absoluteUrl('pages/nova-senha.html') }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success('Convite enviado por e-mail.');
    } catch (err) {
      const { notDeployed, message } = await functionError(err);
      toast.error(notDeployed
        ? 'A Edge Function "admin-users" não está publicada. Publique-a (veja o README) ou peça ao cliente para criar a conta com este e-mail em "Criar conta".'
        : message, { timeout: 10000 });
    } finally { setLoading(btn, false); }
  });

  $('#btn-delete-client')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Excluir cliente', message: `Excluir ${client.name}? Só é possível excluir clientes sem propostas ou projetos. Mensagens e arquivos vinculados serão removidos. Esta ação não pode ser desfeita.`, confirmText: 'Excluir', danger: true });
    if (!ok) return;
    try { await q(db('clients').delete().eq('id', id)); invalidateClients(); toast.success('Cliente excluído.'); location.hash = '#clientes'; } catch (err) { toast.error(friendlyError(err)); }
  });
}
