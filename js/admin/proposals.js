/** Gestão de propostas comerciais: criação, itens, valores, prazos, envio e acompanhamento. */
import { html, mount, $, debounce } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, skeletonLines, emptyState, confirmDialog } from '../core/ui.js';
import { money, date, dateTime } from '../core/format.js';
import { PROPOSAL_STATUS, PROPOSAL_EVENT, badge } from '../core/status.js';
import { validate, validators as v, liveClear } from '../core/validation.js';
import { friendlyError } from '../core/supabase.js';
import { q, qCount, db } from '../core/data.js';
import { ctx, PAGE_SIZE, pagination, pageHead, searchTerm, clientOptions } from './context.js';

const filters = { status: '', search: '', page: 1 };
const EDITABLE = ['draft', 'changes_requested', 'rejected', 'expired', 'cancelled'];

export async function viewProposals(view, param, stale) {
  if (param && param.startsWith('nova')) return editor(view, null, new URLSearchParams(param.split('?')[1] || ''), stale);
  if (param) return editor(view, param, null, stale);

  mount(view, html`
    ${pageHead('Propostas', 'Crie, envie e acompanhe propostas comerciais.', html`<a class="btn btn-primary btn-sm" href="#propostas/nova">${icon('plus')} Nova proposta</a>`)}
    <div class="toolbar">
      <input class="input search" type="search" id="p-search" placeholder="Buscar por título ou número" value="${filters.search}" aria-label="Buscar propostas">
      <select class="select" id="p-status" aria-label="Status"><option value="">Todos os status</option>${Object.entries(PROPOSAL_STATUS).map(([k, [l]]) => html`<option value="${k}" ${filters.status === k ? 'selected' : ''}>${l}</option>`)}</select>
    </div>
    <div class="panel"><div id="prop-table"></div><div id="prop-pages"></div></div>`);

  const load = async () => {
    mount($('#prop-table'), skeletonLines(6));
    let query = db('proposals').select('id, number, title, status, total, created_at, sent_at, valid_until, clients(name, company)', { count: 'exact' })
      .order('created_at', { ascending: false }).range((filters.page - 1) * PAGE_SIZE, filters.page * PAGE_SIZE - 1);
    if (filters.status) query = query.eq('status', filters.status);
    const term = searchTerm(filters.search);
    if (term) query = query.or(`title.ilike.%${term}%,number.ilike.%${term}%`);
    const { data, count } = await qCount(query);
    if (stale()) return;
    mount($('#prop-table'), data.length ? html`<div class="table-wrap" style="border:0"><table class="table">
      <thead><tr><th>Número</th><th>Título</th><th>Cliente</th><th class="num">Total</th><th>Status</th><th>Criada</th></tr></thead>
      <tbody>${data.map((p) => html`<tr class="is-clickable" data-href="#propostas/${p.id}" tabindex="0">
        <td class="cell-title">${p.number}</td><td>${p.title}</td><td>${p.clients?.name || '—'}<div class="cell-sub">${p.clients?.company || ''}</div></td>
        <td class="num">${money(p.total)}</td><td>${badge(PROPOSAL_STATUS, p.status)}</td><td>${date(p.created_at)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="panel-body">${emptyState({ iconName: 'file-text', title: 'Nenhuma proposta', text: 'Crie uma proposta a partir de um lead ou de um cliente.', action: html`<a class="btn btn-primary btn-sm" href="#propostas/nova">Nova proposta</a>` })}</div>`);
    pagination($('#prop-pages'), { page: filters.page, total: count, onChange: (p) => { filters.page = p; load(); } });
  };
  $('#prop-table').addEventListener('click', (e) => { const tr = e.target.closest('[data-href]'); if (tr) location.hash = tr.dataset.href; });
  $('#prop-table').addEventListener('keydown', (e) => { const tr = e.target.closest('[data-href]'); if (tr && e.key === 'Enter') location.hash = tr.dataset.href; });
  $('#p-search').addEventListener('input', debounce((e) => { filters.search = e.target.value; filters.page = 1; load(); }, 350));
  $('#p-status').addEventListener('change', (e) => { filters.status = e.target.value; filters.page = 1; load(); });
  await load();
}

function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

async function editor(view, id, params, stale) {
  mount(view, skeletonLines(10));
  const [clients, services, proposal] = await Promise.all([
    clientOptions(true),
    q(db('services').select('id, title').eq('is_active', true).order('sort_order')),
    id ? q(db('proposals').select('*, proposal_items(*), proposal_events(*, profiles:actor_id(full_name)), clients(name, profile_id)').eq('id', id).maybeSingle()) : null
  ]);
  if (stale()) return;
  if (id && !proposal) { mount(view, emptyState({ iconName: 'file-text', title: 'Proposta não encontrada', action: html`<a class="btn btn-ghost btn-sm" href="#propostas">Voltar</a>` })); return; }

  // Valores iniciais (nova proposta a partir de lead/cliente)
  let p = proposal;
  let lead = null;
  if (!p) {
    const leadId = params?.get('lead');
    if (leadId) lead = await q(db('leads').select('id, full_name, email, company, phone, segment, client_id, service_id, service_name, problem_description, project_goal, desired_features').eq('id', leadId).maybeSingle());
    p = {
      client_id: params?.get('client') || lead?.client_id || '', lead_id: lead?.id || null,
      title: lead?.service_name ? `${lead.service_name}${lead.company ? ` — ${lead.company}` : ''}` : '',
      summary: lead?.project_goal || '', scope: lead?.desired_features || '', payment_terms: '', conditions: '',
      delivery_days: '', valid_until: addDays(15), discount: 0, status: 'draft',
      proposal_items: lead?.service_id ? [{ service_id: lead.service_id, description: lead.service_name, quantity: 1, unit_price: 0 }] : []
    };
  }
  const editable = EDITABLE.includes(p.status);
  const clientLocked = id && p.status !== 'draft';
  let items = [...(p.proposal_items || [])].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map((i) => ({ service_id: i.service_id || '', description: i.description, quantity: Number(i.quantity), unit_price: Number(i.unit_price) }));
  if (!items.length) items.push({ service_id: '', description: '', quantity: 1, unit_price: 0 });
  const events = [...(p.proposal_events || [])].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const needsClient = lead && !lead.client_id;

  mount(view, html`
    <div><a class="back-link" href="#propostas">${icon('arrow-left')} Propostas</a>
      <div class="detail-head"><div><div class="cell-sub">${id ? p.number : 'Nova proposta'}${p.clients?.name ? ` · ${p.clients.name}` : ''}</div><h2>${id ? p.title : 'Nova proposta comercial'}</h2></div>
        <div class="flex flex-wrap">${id ? badge(PROPOSAL_STATUS, p.status) : ''}</div></div></div>
    ${needsClient ? html`<div class="form-alert warning">${icon('alert-triangle')}<div>Este lead ainda não é um cliente. <a class="link" href="#leads/${lead.id}">Converta o lead em cliente</a> antes de criar a proposta, ou selecione um cliente existente abaixo.</div></div>` : ''}
    ${p.status === 'changes_requested' && p.client_response_note ? html`<div class="form-alert warning">${icon('edit')}<div><strong>O cliente solicitou alterações:</strong><br><span class="pre-line">${p.client_response_note}</span></div></div>` : ''}
    ${p.status === 'rejected' && p.client_response_note ? html`<div class="form-alert error">${icon('x')}<div><strong>Motivo da recusa:</strong><br><span class="pre-line">${p.client_response_note}</span></div></div>` : ''}
    ${['sent', 'viewed'].includes(p.status) ? html`<div class="form-alert info">${icon('info')}<div>Proposta enviada e aguardando resposta do cliente${p.clients?.profile_id ? '' : ' (o cliente ainda não tem acesso ao portal — convide-o na página do cliente)'}.</div></div>` : ''}
    ${p.status === 'approved' ? html`<div class="form-alert success">${icon('check-circle')}<div>Proposta aprovada em ${dateTime(p.responded_at)}. Itens e valores estão bloqueados.</div></div>` : ''}

    <form id="proposal-form" class="stack" novalidate>
      <div class="panel"><div class="panel-head"><h3>Dados da proposta</h3></div><div class="panel-body form">
        <div class="form-row">
          <div class="field"><label for="pf-client">Cliente <span class="req">*</span></label>
            <select class="select" id="pf-client" name="client_id" ${clientLocked || !editable ? 'disabled' : ''}><option value="">Selecione…</option>${clients.map((c) => html`<option value="${c.id}" ${p.client_id === c.id ? 'selected' : ''}>${c.name}${c.company ? ` — ${c.company}` : ''}</option>`)}</select>
            <span class="field-error"></span></div>
          <div class="field"><label for="pf-title">Título <span class="req">*</span></label><input class="input" id="pf-title" name="title" maxlength="160" value="${p.title || ''}" ${editable ? '' : 'disabled'}><span class="field-error"></span></div>
        </div>
        <div class="field"><label for="pf-summary">Resumo</label><textarea class="textarea" id="pf-summary" name="summary" maxlength="5000" rows="3" ${editable ? '' : 'disabled'}>${p.summary || ''}</textarea></div>
        <div class="field"><label for="pf-scope">Escopo detalhado</label><textarea class="textarea" id="pf-scope" name="scope" maxlength="10000" rows="5" ${editable ? '' : 'disabled'}>${p.scope || ''}</textarea></div>
      </div></div>

      <div class="panel"><div class="panel-head"><h3>Serviços e valores</h3>${editable ? html`<button type="button" class="btn btn-ghost btn-xs" id="add-item">${icon('plus')} Adicionar item</button>` : ''}</div><div class="panel-body">
        <div class="items-editor">
          <div class="row head"><span>Serviço</span><span>Descrição</span><span>Qtd.</span><span>Valor unitário (R$)</span><span>Total</span><span></span></div>
          <div id="items-rows"></div>
        </div>
        <div class="form-row mt-3">
          <div class="field"><label for="pf-discount">Desconto (R$)</label><input class="input" type="number" min="0" step="0.01" id="pf-discount" name="discount" value="${Number(p.discount || 0)}" ${editable ? '' : 'disabled'}></div>
          <div class="totals" id="totals"></div>
        </div>
      </div></div>

      <div class="panel"><div class="panel-head"><h3>Prazos e condições</h3></div><div class="panel-body form">
        <div class="form-row">
          <div class="field"><label for="pf-days">Prazo de entrega (dias)</label><input class="input" type="number" min="1" max="1000" id="pf-days" name="delivery_days" value="${p.delivery_days || ''}" ${editable ? '' : 'disabled'}></div>
          <div class="field"><label for="pf-valid">Validade da proposta</label><input class="input" type="date" id="pf-valid" name="valid_until" value="${p.valid_until || ''}" ${editable ? '' : 'disabled'}></div>
        </div>
        <div class="field"><label for="pf-payment">Condições de pagamento</label><textarea class="textarea" id="pf-payment" name="payment_terms" maxlength="3000" rows="3" placeholder="Ex.: 40% na aprovação, 30% na entrega da etapa 2 e 30% na entrega final." ${editable ? '' : 'disabled'}>${p.payment_terms || ''}</textarea></div>
        <div class="field"><label for="pf-conditions">Outras condições</label><textarea class="textarea" id="pf-conditions" name="conditions" maxlength="5000" rows="3" placeholder="Garantia, suporte incluído, hospedagem, propriedade do código, reajustes…" ${editable ? '' : 'disabled'}>${p.conditions || ''}</textarea></div>
      </div></div>

      <div class="flex flex-wrap justify-between">
        <div class="flex flex-wrap">
          ${id && ctx.isAdmin && ['draft', 'cancelled'].includes(p.status) ? html`<button type="button" class="btn btn-danger" id="btn-delete">${icon('trash')} Excluir</button>` : ''}
          ${id && ['sent', 'viewed', 'changes_requested'].includes(p.status) ? html`<button type="button" class="btn btn-ghost" id="btn-cancel">${icon('ban')} Cancelar proposta</button>` : ''}
          ${id && ['sent', 'viewed'].includes(p.status) ? html`<button type="button" class="btn btn-ghost" id="btn-reopen">${icon('edit')} Voltar para rascunho</button>` : ''}
        </div>
        <div class="flex flex-wrap">
          ${editable ? html`<button type="submit" class="btn btn-ghost" data-mode="save">${icon('check')} Salvar rascunho</button>
            <button type="submit" class="btn btn-accent" data-mode="send">${icon('send')} ${p.status === 'draft' ? 'Salvar e enviar ao cliente' : 'Salvar e reenviar'}</button>` : ''}
          ${p.status === 'approved' ? html`<button type="button" class="btn btn-primary" id="btn-project">${icon('briefcase')} Criar projeto</button>` : ''}
        </div>
      </div>
    </form>

    ${events.length ? html`<div class="panel"><div class="panel-head"><h3>Histórico da proposta</h3></div><div class="panel-body"><div class="timeline">
      ${events.map((ev, i) => html`<div class="timeline-item ${i === events.length - 1 ? 'is-current' : ''}"><div class="what">${PROPOSAL_EVENT[ev.action] || ev.action}${ev.profiles?.full_name ? html` <span class="cell-sub">por ${ev.profiles.full_name}</span>` : ''}</div><div class="when">${dateTime(ev.created_at)}</div>${ev.note ? html`<div class="note">${ev.note}</div>` : ''}</div>`)}
    </div></div></div>` : ''}`);

  const form = $('#proposal-form');
  liveClear(form);

  const subtotal = () => items.reduce((s, i) => s + Math.round((Number(i.quantity) || 0) * (Number(i.unit_price) || 0) * 100) / 100, 0);
  function renderTotals() {
    const sub = subtotal();
    const disc = Math.min(Number(form.discount.value) || 0, sub);
    mount($('#totals'), html`<div><span>Subtotal</span><span>${money(sub)}</span></div><div><span>Desconto</span><span>− ${money(disc)}</span></div><div class="grand"><span>Total</span><span>${money(sub - disc)}</span></div>`);
  }
  function renderItems() {
    mount($('#items-rows'), html`${items.map((it, i) => html`<div class="row" data-i="${i}">
      <select class="select input-sm" data-k="service_id" aria-label="Serviço" ${editable ? '' : 'disabled'}><option value="">Personalizado</option>${services.map((s) => html`<option value="${s.id}" ${it.service_id === s.id ? 'selected' : ''}>${s.title}</option>`)}</select>
      <input class="input input-sm" data-k="description" maxlength="500" placeholder="Descrição do item" value="${it.description}" aria-label="Descrição" ${editable ? '' : 'disabled'}>
      <label class="item-cell"><span class="item-label">Qtd.</span><input class="input input-sm" data-k="quantity" type="number" inputmode="decimal" min="0.01" step="0.01" value="${it.quantity}" aria-label="Quantidade" ${editable ? '' : 'disabled'}></label>
      <label class="item-cell"><span class="item-label">Valor unit. (R$)</span><input class="input input-sm" data-k="unit_price" type="number" inputmode="decimal" min="0" step="0.01" value="${it.unit_price}" aria-label="Valor unitário" ${editable ? '' : 'disabled'}></label>
      <span class="line-total"><span class="item-label">Total do item</span><span class="line-value">${money((Number(it.quantity) || 0) * (Number(it.unit_price) || 0))}</span></span>
      ${editable ? html`<button type="button" class="btn btn-ghost btn-icon btn-sm" data-remove="${i}" aria-label="Remover item">${icon('trash')}</button>` : html`<span></span>`}
    </div>`)}`);
    renderTotals();
  }
  renderItems();

  $('#items-rows').addEventListener('input', (e) => {
    const row = e.target.closest('[data-i]');
    if (!row) return;
    const it = items[Number(row.dataset.i)];
    const k = e.target.dataset.k;
    it[k] = ['quantity', 'unit_price'].includes(k) ? e.target.value : e.target.value;
    if (k === 'service_id' && e.target.value && !it.description) {
      it.description = services.find((s) => s.id === e.target.value)?.title || '';
      row.querySelector('[data-k=description]').value = it.description;
    }
    row.querySelector('.line-value').textContent = money((Number(it.quantity) || 0) * (Number(it.unit_price) || 0));
    renderTotals();
  });
  $('#items-rows').addEventListener('change', (e) => { if (e.target.dataset.k === 'service_id') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  $('#items-rows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (!b) return;
    items.splice(Number(b.dataset.remove), 1);
    if (!items.length) items.push({ service_id: '', description: '', quantity: 1, unit_price: 0 });
    renderItems();
  });
  $('#add-item')?.addEventListener('click', () => { items.push({ service_id: '', description: '', quantity: 1, unit_price: 0 }); renderItems(); });
  form.discount.addEventListener('input', renderTotals);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = e.submitter?.dataset.mode || 'save';
    if (!validate(form, { client_id: [v.required], title: [v.required, v.min(3)] })) return;
    const clean = items.filter((i) => i.description.trim());
    if (clean.some((i) => !(Number(i.quantity) > 0) || Number(i.unit_price) < 0)) { toast.error('Verifique quantidades e valores dos itens.'); return; }
    if (mode === 'send') {
      if (!clean.length || subtotal() <= 0) { toast.error('Adicione ao menos um item com valor antes de enviar.'); return; }
      const ok = await confirmDialog({ title: 'Enviar proposta', message: 'O cliente será notificado e poderá aprovar, recusar ou solicitar alterações pela área do cliente.', confirmText: 'Enviar' });
      if (!ok) return;
    }
    const btn = e.submitter;
    setLoading(btn, true);
    try {
      const data = {
        title: form.title.value.trim(),
        summary: form.summary.value.trim() || null,
        scope: form.scope.value.trim() || null,
        payment_terms: form.payment_terms.value.trim() || null,
        conditions: form.conditions.value.trim() || null,
        delivery_days: form.delivery_days.value ? Number(form.delivery_days.value) : null,
        valid_until: form.valid_until.value || null,
        discount: Math.max(0, Number(form.discount.value) || 0)
      };
      if (!clientLocked) data.client_id = form.client_id.value;
      let pid = id;
      if (!id) {
        const created = await q(db('proposals').insert({ ...data, lead_id: p.lead_id || null, created_by: ctx.profile.id }).select('id').single());
        pid = created.id;
      } else {
        await q(db('proposals').update(data).eq('id', id));
        await q(db('proposal_items').delete().eq('proposal_id', id));
      }
      if (clean.length) {
        await q(db('proposal_items').insert(clean.map((i, idx) => ({
          proposal_id: pid, service_id: i.service_id || null, description: i.description.trim(),
          quantity: Number(i.quantity), unit_price: Number(i.unit_price), sort_order: idx
        }))));
      }
      // O total é recalculado pelo banco; reaplica o desconto após os itens.
      await q(db('proposals').update({ discount: data.discount }).eq('id', pid));
      if (mode === 'send') await q(db('proposals').update({ status: 'sent' }).eq('id', pid));
      toast.success(mode === 'send' ? 'Proposta enviada ao cliente.' : 'Rascunho salvo.');
      ctx.refreshCounts?.();
      if (!id) location.hash = `#propostas/${pid}`; else ctx.router.render();
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });

  const setStatus = async (status, msg) => {
    try { await q(db('proposals').update({ status }).eq('id', id)); toast.success(msg); ctx.router.render(); } catch (err) { toast.error(friendlyError(err)); }
  };
  $('#btn-cancel')?.addEventListener('click', async () => {
    if (await confirmDialog({ title: 'Cancelar proposta', message: 'A proposta deixará de aguardar resposta do cliente.', confirmText: 'Cancelar proposta', danger: true })) setStatus('cancelled', 'Proposta cancelada.');
  });
  $('#btn-reopen')?.addEventListener('click', async () => {
    if (await confirmDialog({ title: 'Voltar para rascunho', message: 'A proposta ficará oculta para o cliente até ser reenviada.', confirmText: 'Voltar para rascunho' })) setStatus('draft', 'Proposta reaberta como rascunho.');
  });
  $('#btn-delete')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Excluir proposta', message: 'Excluir definitivamente esta proposta? Esta ação não pode ser desfeita.', confirmText: 'Excluir', danger: true }))) return;
    try { await q(db('proposals').delete().eq('id', id)); toast.success('Proposta excluída.'); location.hash = '#propostas'; } catch (err) { toast.error(friendlyError(err)); }
  });
  $('#btn-project')?.addEventListener('click', async () => {
    const { projectModal } = await import('./projects.js');
    projectModal(null, { clientId: p.client_id, proposalId: id, name: p.title, description: p.summary, days: p.delivery_days }, (proj) => { location.hash = `#projetos/${proj.id}`; });
  });
}
