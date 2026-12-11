/** Gestão de leads: listagem, detalhes, classificação, status, notas e contatos. */
import { html, mount, $, debounce } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, skeletonLines, emptyState, confirmDialog } from '../core/ui.js';
import { dateTime, fileSize, whatsappLink, relativeTime } from '../core/format.js';
import { LEAD_STATUS, PRIORITY, INTERACTION_TYPE, badge, label } from '../core/status.js';
import { friendlyError } from '../core/supabase.js';
import { openPrivateFile } from '../core/files.js';
import { q, qCount, db } from '../core/data.js';
import { ctx, PAGE_SIZE, pagination, pageHead, searchTerm, invalidateClients } from './context.js';

const filters = { status: '', source: '', priority: '', search: '', page: 1 };

export async function viewLeads(view, id, stale) {
  if (id) return viewLead(view, id, stale);
  mount(view, html`
    ${pageHead('Leads e solicitações', 'Orçamentos e contatos recebidos pelo site.')}
    <div class="toolbar">
      <input class="input search" type="search" id="f-search" placeholder="Buscar por nome, e-mail, empresa ou protocolo" value="${filters.search}" aria-label="Buscar">
      <select class="select" id="f-status" aria-label="Filtrar por status"><option value="">Todos os status</option>${Object.entries(LEAD_STATUS).map(([k, [l]]) => html`<option value="${k}" ${filters.status === k ? 'selected' : ''}>${l}</option>`)}</select>
      <select class="select" id="f-priority" aria-label="Filtrar por prioridade"><option value="">Todas as prioridades</option>${Object.entries(PRIORITY).map(([k, [l]]) => html`<option value="${k}" ${filters.priority === k ? 'selected' : ''}>${l}</option>`)}</select>
      <select class="select" id="f-source" aria-label="Filtrar por origem"><option value="">Todas as origens</option><option value="orcamento" ${filters.source === 'orcamento' ? 'selected' : ''}>Orçamento</option><option value="contato" ${filters.source === 'contato' ? 'selected' : ''}>Contato</option></select>
    </div>
    <div class="panel"><div id="leads-table">${skeletonLines(6)}</div><div id="leads-pages"></div></div>`);

  const load = async () => {
    mount($('#leads-table'), skeletonLines(6));
    let query = db('leads').select('id, protocol, source, full_name, email, company, service_name, budget_range, status, priority, score, created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range((filters.page - 1) * PAGE_SIZE, filters.page * PAGE_SIZE - 1);
    if (filters.status) query = query.eq('status', filters.status);
    if (filters.priority) query = query.eq('priority', filters.priority);
    if (filters.source) query = query.eq('source', filters.source);
    const term = searchTerm(filters.search);
    if (term) query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,company.ilike.%${term}%,protocol.ilike.%${term}%`);
    const { data, count } = await qCount(query);
    if (stale()) return;
    mount($('#leads-table'), data.length ? html`<div class="table-wrap" style="border:0"><table class="table">
      <thead><tr><th>Protocolo</th><th>Contato</th><th>Serviço</th><th>Investimento</th><th>Prioridade</th><th>Status</th><th>Recebido</th></tr></thead>
      <tbody>${data.map((l) => html`<tr class="is-clickable" data-href="#leads/${l.id}" tabindex="0">
        <td><span class="cell-title">${l.protocol}</span><div class="cell-sub">${l.source === 'contato' ? 'Contato' : 'Orçamento'}</div></td>
        <td><span class="cell-title">${l.full_name}</span><div class="cell-sub">${l.company || l.email}</div></td>
        <td>${l.service_name || '—'}</td><td>${l.budget_range || '—'}</td>
        <td>${badge(PRIORITY, l.priority)}${l.score != null ? html` <span class="cell-sub">${l.score} pts</span>` : ''}</td>
        <td>${badge(LEAD_STATUS, l.status)}</td><td><span title="${dateTime(l.created_at)}">${relativeTime(l.created_at)}</span></td></tr>`)}</tbody></table></div>`
      : html`<div class="panel-body">${emptyState({ iconName: 'target', title: 'Nenhum lead encontrado', text: 'Ajuste os filtros ou aguarde novas solicitações.' })}</div>`);
    pagination($('#leads-pages'), { page: filters.page, total: count, onChange: (p) => { filters.page = p; load(); } });
  };

  $('#leads-table').addEventListener('click', (e) => { const tr = e.target.closest('[data-href]'); if (tr) location.hash = tr.dataset.href; });
  $('#leads-table').addEventListener('keydown', (e) => { const tr = e.target.closest('[data-href]'); if (tr && e.key === 'Enter') location.hash = tr.dataset.href; });
  $('#f-search').addEventListener('input', debounce((e) => { filters.search = e.target.value; filters.page = 1; load(); }, 350));
  ['status', 'priority', 'source'].forEach((k) => $(`#f-${k}`).addEventListener('change', (e) => { filters[k] = e.target.value; filters.page = 1; load(); }));
  await load();
}

async function viewLead(view, id, stale) {
  mount(view, skeletonLines(10));
  const [lead, interactions, history, files, staff] = await Promise.all([
    q(db('leads').select('*, clients(id, name)').eq('id', id).maybeSingle()),
    q(db('lead_interactions').select('*, profiles:created_by(full_name)').eq('lead_id', id).order('created_at', { ascending: false })),
    q(db('lead_status_history').select('*').eq('lead_id', id).order('created_at')),
    q(db('attachments').select('*').eq('lead_id', id).order('created_at')),
    q(db('profiles').select('id, full_name, email').in('role', ['admin', 'staff']).eq('is_blocked', false).order('full_name'))
  ]);
  if (stale()) return;
  if (!lead) { mount(view, emptyState({ iconName: 'target', title: 'Lead não encontrado', action: html`<a class="btn btn-ghost btn-sm" href="#leads">Voltar</a>` })); return; }
  const wa = whatsappLink(lead.phone, `Olá, ${lead.full_name.split(' ')[0]}! Aqui é da CaioSystem, sobre a sua solicitação ${lead.protocol}.`);
  const row = (k, v) => (v ? html`<dt>${k}</dt><dd>${v}</dd>` : '');

  mount(view, html`
    <div><a class="back-link" href="#leads">${icon('arrow-left')} Leads</a>
      <div class="detail-head"><div><div class="cell-sub">${lead.protocol} · ${lead.source === 'contato' ? 'Contato' : 'Orçamento'} · ${dateTime(lead.created_at)}</div><h2>${lead.full_name}${lead.company ? ` — ${lead.company}` : ''}</h2></div>
        <div class="flex flex-wrap">${badge(LEAD_STATUS, lead.status)}${badge(PRIORITY, lead.priority)}</div></div></div>
    <div class="flex flex-wrap">
      ${wa ? html`<a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')} WhatsApp</a>` : ''}
      <a class="btn btn-ghost btn-sm" href="mailto:${lead.email}?subject=${encodeURIComponent(`CaioSystem — Solicitação ${lead.protocol}`)}">${icon('mail')} E-mail</a>
      ${lead.client_id ? html`<a class="btn btn-ghost btn-sm" href="#clientes/${lead.client_id}">${icon('user')} Cliente: ${lead.clients?.name || 'ver'}</a>`
        : html`<button class="btn btn-ghost btn-sm" id="btn-convert">${icon('users')} Converter em cliente</button>`}
      <a class="btn btn-primary btn-sm" href="#propostas/nova?lead=${lead.id}">${icon('file-text')} Criar proposta</a>
      ${ctx.isAdmin ? html`<button class="btn btn-danger btn-sm" id="btn-delete-lead">${icon('trash')} Excluir</button>` : ''}
    </div>
    <div class="panel-grid">
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Dados da solicitação</h3></div><div class="panel-body"><dl class="dl">
          ${row('E-mail', lead.email)}${row('Telefone', lead.phone)}${row('Empresa', lead.company)}${row('Segmento', lead.segment)}
          ${row('Serviço', lead.service_name)}${row('Assunto', lead.subject)}${row(lead.source === 'contato' ? 'Mensagem' : 'Problema', lead.problem_description)}
          ${row('Objetivo', lead.project_goal)}${row('Funcionalidades', lead.desired_features)}${row('Investimento', lead.budget_range)}${row('Prazo', lead.deadline)}
        </dl></div></div>
        <div class="panel"><div class="panel-head"><h3>Anexos</h3></div>
          ${files.length ? html`<div class="list">${files.map((f) => html`<div class="list-item">${icon('file')}<div class="grow"><div class="title">${f.file_name}</div><div class="sub">${fileSize(f.size_bytes)} · ${f.mime_type || ''}</div></div><button class="btn btn-ghost btn-sm" data-file="${f.path}" data-bucket="${f.bucket}">${icon('download')} Abrir</button></div>`)}</div>`
            : html`<div class="panel-body muted">Nenhum anexo enviado.</div>`}
        </div>
        <div class="panel"><div class="panel-head"><h3>Contatos e observações internas</h3></div><div class="panel-body stack">
          <form class="form" id="interaction-form" novalidate>
            <div class="form-row" style="grid-template-columns:200px 1fr">
              <div class="field"><label for="i-type">Tipo</label><select class="select" id="i-type" name="type">${Object.entries(INTERACTION_TYPE).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select></div>
              <div class="field"><label for="i-content">Registro</label><textarea class="textarea" id="i-content" name="content" rows="2" maxlength="5000" placeholder="Ex.: Liguei e agendamos reunião para quinta-feira." style="min-height:48px"></textarea><span class="field-error"></span></div>
            </div>
            <div><button class="btn btn-primary btn-sm" type="submit">${icon('plus')} Registrar</button></div>
          </form>
          ${interactions.length ? html`<div class="timeline">${interactions.map((it) => html`<div class="timeline-item">
            <div class="what">${INTERACTION_TYPE[it.type]} <span class="cell-sub">por ${it.profiles?.full_name || 'equipe'}</span></div>
            <div class="when">${dateTime(it.created_at)}</div><div class="note">${it.content}</div></div>`)}</div>` : html`<p class="muted small">Nenhum registro ainda.</p>`}
        </div></div>
      </div>
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Classificação</h3></div><div class="panel-body">
          <form class="form" id="classify-form">
            <div class="field"><label for="l-status">Status</label><select class="select" id="l-status" name="status">${Object.entries(LEAD_STATUS).map(([k, [l]]) => html`<option value="${k}" ${lead.status === k ? 'selected' : ''}>${l}</option>`)}</select></div>
            <div class="field"><label for="l-priority">Prioridade</label><select class="select" id="l-priority" name="priority">${Object.entries(PRIORITY).map(([k, [l]]) => html`<option value="${k}" ${lead.priority === k ? 'selected' : ''}>${l}</option>`)}</select></div>
            <div class="field"><label for="l-score">Pontuação da oportunidade (0–100)</label><input class="input" type="number" min="0" max="100" id="l-score" name="score" value="${lead.score ?? ''}"></div>
            <div class="field"><label for="l-assigned">Responsável</label><select class="select" id="l-assigned" name="assigned_to"><option value="">Ninguém</option>${staff.map((s) => html`<option value="${s.id}" ${lead.assigned_to === s.id ? 'selected' : ''}>${s.full_name || s.email}</option>`)}</select></div>
            <button class="btn btn-primary" type="submit">Salvar classificação</button>
          </form>
        </div></div>
        <div class="panel"><div class="panel-head"><h3>Histórico de status</h3></div><div class="panel-body"><div class="timeline">
          ${history.map((h, i) => html`<div class="timeline-item ${i === history.length - 1 ? 'is-current' : ''}"><div class="what">${label(LEAD_STATUS, h.status)}</div><div class="when">${dateTime(h.created_at)}</div></div>`)}
        </div></div></div>
      </div>
    </div>`);

  view.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', async () => {
    try { await openPrivateFile(b.dataset.bucket, b.dataset.file); } catch (err) { toast.error(friendlyError(err)); }
  }));

  $('#classify-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const score = f.score.value === '' ? null : Math.max(0, Math.min(100, Number(f.score.value)));
    const btn = f.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      await q(db('leads').update({ status: f.status.value, priority: f.priority.value, score, assigned_to: f.assigned_to.value || null }).eq('id', id));
      toast.success('Lead atualizado.');
      ctx.refreshCounts?.();
      ctx.router.render();
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });

  $('#interaction-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const content = f.content.value.trim();
    if (!content) { f.content.closest('.field').classList.add('has-error'); f.content.closest('.field').querySelector('.field-error').textContent = 'Descreva o registro.'; return; }
    const btn = f.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      await q(db('lead_interactions').insert({ lead_id: id, type: f.type.value, content, created_by: ctx.profile.id }));
      if (lead.status === 'new' && f.type.value !== 'note') await q(db('leads').update({ status: 'contacted' }).eq('id', id));
      toast.success('Registro adicionado.');
      ctx.router.render();
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });

  $('#btn-convert')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setLoading(btn, true);
    try {
      const existing = await q(db('clients').select('id').ilike('email', lead.email.replace(/[%_]/g, '\\$&')).maybeSingle());
      const clientId = existing?.id || (await q(db('clients').insert({
        name: lead.full_name, email: lead.email.toLowerCase(), phone: lead.phone, company: lead.company, segment: lead.segment, created_by: ctx.profile.id
      }).select('id').single())).id;
      await q(db('leads').update({ client_id: clientId, status: ['new', 'in_review', 'contacted'].includes(lead.status) ? 'qualified' : lead.status }).eq('id', id));
      invalidateClients();
      toast.success(existing ? 'Lead vinculado ao cliente existente.' : 'Cliente criado e vinculado ao lead.');
      ctx.router.render();
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });

  $('#btn-delete-lead')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Excluir lead', message: `Excluir definitivamente a solicitação ${lead.protocol}? Anexos e registros vinculados também serão removidos. Esta ação não pode ser desfeita.`, confirmText: 'Excluir', danger: true });
    if (!ok) return;
    try { await q(db('leads').delete().eq('id', id)); toast.success('Lead excluído.'); location.hash = '#leads'; } catch (err) { toast.error(friendlyError(err)); }
  });
}
