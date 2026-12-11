/**
 * ÁREA DO CLIENTE
 * Rotas: #inicio, #solicitacoes, #propostas[/id], #projetos[/id], #arquivos,
 *        #mensagens, #notificacoes, #perfil
 *
 * Toda leitura é limitada pelo banco (RLS): o cliente só recebe os próprios
 * dados. Ações sensíveis (responder proposta, marcar como lido) usam RPCs.
 */
import { html, mount, $, formToObject } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, skeletonCards, skeletonLines, emptyState, confirmDialog, openModal } from '../core/ui.js';
import { money, date, dateTime, relativeTime, fileSize, maskPhone } from '../core/format.js';
import { LEAD_STATUS, PROPOSAL_STATUS, PROPOSAL_EVENT, PROJECT_STATUS, STAGE_STATUS, TASK_STATUS, badge } from '../core/status.js';
import { validate, validators as v, liveClear } from '../core/validation.js';
import { supabase, friendlyError } from '../core/supabase.js';
import { guard, updatePassword, clearProfileCache, url } from '../core/auth.js';
import { renderShell, createRouter, initNotifications, setNavCount, renderNotConfigured } from '../core/app-shell.js';
import { q, rpc, db } from '../core/data.js';
import { uploadFile, openPrivateFile, checkFile, DOC_ACCEPT } from '../core/files.js';
import { CONFIG } from '../config.js';

const NAV = [
  { group: 'Visão geral' },
  { id: 'inicio', label: 'Início', icon: 'dashboard' },
  { id: 'solicitacoes', label: 'Solicitações', icon: 'list' },
  { id: 'propostas', label: 'Propostas e orçamentos', icon: 'file-text' },
  { id: 'projetos', label: 'Projetos', icon: 'briefcase' },
  { group: 'Comunicação' },
  { id: 'mensagens', label: 'Mensagens', icon: 'message' },
  { id: 'arquivos', label: 'Arquivos', icon: 'folder' },
  { id: 'notificacoes', label: 'Notificações', icon: 'bell' },
  { group: 'Conta' },
  { id: 'perfil', label: 'Meu perfil', icon: 'user' }
];
const TITLES = {
  inicio: 'Início', solicitacoes: 'Solicitações', propostas: 'Propostas e orçamentos', projetos: 'Projetos',
  mensagens: 'Mensagens', arquivos: 'Arquivos', notificacoes: 'Notificações', perfil: 'Meu perfil'
};

const state = { profile: null, clientId: null, route: '' };
let router;

if (!supabase) renderNotConfigured();
else start();

async function start() {
  const ctx = await guard(['client']);
  if (!ctx) return;
  state.profile = ctx.profile;
  renderShell({ profile: ctx.profile, nav: NAV, areaLabel: 'Área do cliente' });
  state.clientId = await rpc('current_client_id').catch(() => null);

  router = createRouter({
    inicio: viewHome, solicitacoes: viewRequests, propostas: viewProposals, projetos: viewProjects,
    mensagens: viewMessages, arquivos: viewFiles, notificacoes: viewNotifications, perfil: viewProfile
  }, { fallback: 'inicio', titles: TITLES });
  window.addEventListener('hashchange', () => { state.route = location.hash.slice(1).split('/')[0]; });
  state.route = location.hash.slice(1).split('/')[0];
  router.render();

  initNotifications(ctx.profile, { onNew: () => refreshCounts() });
  refreshCounts();
  subscribeMessages();
}

/** Aviso quando a conta ainda não está vinculada a um cadastro de cliente. */
function unlinkedNotice() {
  return state.clientId ? '' : html`<div class="form-alert info">${icon('info')}<div>
    Sua conta ainda não está vinculada a um cadastro de cliente. Isso acontece automaticamente após a confirmação do e-mail.
    Se você já confirmou, fale com a nossa equipe para concluir o vínculo.</div></div>`;
}

async function refreshCounts() {
  if (!state.clientId) return;
  try {
    const { count: pending } = await db('proposals').select('id', { count: 'exact', head: true }).in('status', ['sent', 'viewed']);
    setNavCount('propostas', pending || 0);
    const { count: unread } = await db('messages').select('id', { count: 'exact', head: true })
      .eq('client_id', state.clientId).eq('from_staff', true).is('read_at', null);
    setNavCount('mensagens', unread || 0);
  } catch { /* contadores são informativos */ }
}

/* ================================================================== */
/* INÍCIO                                                              */
/* ================================================================== */
async function viewHome(view, _p, stale) {
  mount(view, html`<div class="kpi-grid">${skeletonCards(4, 'skeleton-card')}</div>${skeletonLines(6)}`);
  const [requests, proposals, projects] = await Promise.all([
    rpc('client_list_requests'),
    q(db('proposals').select('id, number, title, status, total, valid_until, sent_at').order('sent_at', { ascending: false })),
    q(db('projects').select('id, name, status, progress, start_date, due_date').order('created_at', { ascending: false }))
  ]);
  if (stale()) return;
  const waiting = proposals.filter((p) => ['sent', 'viewed'].includes(p.status));
  const active = projects.filter((p) => !['completed', 'cancelled'].includes(p.status));
  const first = (state.profile.full_name || '').split(' ')[0];

  mount(view, html`
    <div class="page-head"><div><h2>Olá${first ? `, ${first}` : ''}!</h2><p>Acompanhe aqui tudo o que está acontecendo com seus projetos.</p></div>
      <a class="btn btn-accent" href="${url('pages/orcamento.html')}">${icon('plus')} Nova solicitação</a></div>
    ${unlinkedNotice()}
    <div class="kpi-grid">
      <div class="kpi"><span class="label">${icon('list')} Solicitações</span><span class="value">${requests.length}</span><span class="hint">${requests.filter((r) => ['new', 'in_review'].includes(r.status)).length} em análise</span></div>
      <div class="kpi accent"><span class="label">${icon('file-text')} Propostas aguardando</span><span class="value">${waiting.length}</span><span class="hint">de ${proposals.length} recebidas</span></div>
      <div class="kpi"><span class="label">${icon('briefcase')} Projetos ativos</span><span class="value">${active.length}</span><span class="hint">${projects.filter((p) => p.status === 'completed').length} concluídos</span></div>
      <div class="kpi"><span class="label">${icon('dollar')} Propostas aprovadas</span><span class="value">${money(proposals.filter((p) => p.status === 'approved').reduce((s, p) => s + Number(p.total), 0))}</span><span class="hint">valor total</span></div>
    </div>
    ${waiting.length ? html`<div class="panel"><div class="panel-head"><h3>Propostas aguardando sua resposta</h3></div><div class="list">
      ${waiting.map((p) => html`<a class="list-item is-clickable" href="#propostas/${p.id}">${icon('file-text')}<div class="grow"><div class="title">${p.title}</div><div class="sub">${p.number} · válida até ${date(p.valid_until)}</div></div><strong>${money(p.total)}</strong>${icon('chevron-right')}</a>`)}
    </div></div>` : ''}
    <div class="panel"><div class="panel-head"><h3>Seus projetos</h3><a class="link small" href="#projetos">Ver todos</a></div><div class="panel-body">
      ${projects.length ? html`<div class="entity-grid">${projects.slice(0, 4).map(projectCard)}</div>`
        : emptyState({ iconName: 'briefcase', title: 'Nenhum projeto ainda', text: 'Quando uma proposta for aprovada, o projeto aparecerá aqui com etapas e progresso.' })}
    </div></div>
    <div class="panel"><div class="panel-head"><h3>Solicitações recentes</h3><a class="link small" href="#solicitacoes">Ver todas</a></div>
      ${requests.length ? html`<div class="list">${requests.slice(0, 5).map((r) => html`<div class="list-item">${icon('list')}<div class="grow"><div class="title">${r.service_name || r.subject || 'Contato'}</div><div class="sub">${r.protocol} · ${dateTime(r.created_at)}</div></div>${badge(LEAD_STATUS, r.status)}</div>`)}</div>`
        : html`<div class="panel-body">${emptyState({ iconName: 'list', title: 'Nenhuma solicitação', text: 'Envie sua primeira solicitação de orçamento.', action: html`<a class="btn btn-accent btn-sm" href="${url('pages/orcamento.html')}">Solicitar orçamento</a>` })}</div>`}
    </div>`);
}

function projectCard(p) {
  return html`<a class="entity-card" href="#projetos/${p.id}">
    <div class="top"><h3>${p.name}</h3>${badge(PROJECT_STATUS, p.status)}</div>
    <div><div class="progress-label"><span>Progresso</span><span>${p.progress}%</span></div><div class="progress"><span style="width:${Number(p.progress) || 0}%"></span></div></div>
    <div class="meta"><span>${icon('calendar')} Início ${date(p.start_date)}</span><span>${icon('target')} Entrega ${date(p.due_date)}</span></div>
  </a>`;
}

/* ================================================================== */
/* SOLICITAÇÕES                                                        */
/* ================================================================== */
async function viewRequests(view, _p, stale) {
  mount(view, skeletonLines(6));
  const rows = await rpc('client_list_requests');
  if (stale()) return;
  mount(view, html`
    <div class="page-head"><div><h2>Solicitações</h2><p>Orçamentos e contatos enviados com o seu e-mail.</p></div>
      <a class="btn btn-accent" href="${url('pages/orcamento.html')}">${icon('plus')} Nova solicitação</a></div>
    ${unlinkedNotice()}
    ${rows.length ? html`<div class="table-wrap"><table class="table">
      <thead><tr><th>Protocolo</th><th>Assunto / serviço</th><th>Investimento</th><th>Enviada em</th><th>Status</th></tr></thead>
      <tbody>${rows.map((r) => html`<tr class="is-clickable" data-id="${r.id}" tabindex="0">
        <td><span class="cell-title">${r.protocol}</span></td>
        <td>${r.service_name || r.subject || 'Contato'}<div class="cell-sub">${r.source === 'contato' ? 'Mensagem de contato' : 'Orçamento'}</div></td>
        <td>${r.budget_range || '—'}</td><td>${dateTime(r.created_at)}</td><td>${badge(LEAD_STATUS, r.status)}</td></tr>`)}</tbody>
    </table></div>` : emptyState({ iconName: 'list', title: 'Nenhuma solicitação encontrada', text: 'Solicitações feitas com o seu e-mail aparecem aqui automaticamente.', action: html`<a class="btn btn-accent btn-sm" href="${url('pages/orcamento.html')}">Solicitar orçamento</a>` })}`);

  const open = (id) => {
    const r = rows.find((x) => x.id === id);
    openModal({
      title: `Solicitação ${r.protocol}`,
      body: html`<div class="mb-2">${badge(LEAD_STATUS, r.status)}</div><dl class="dl">
        <dt>Serviço</dt><dd>${r.service_name || '—'}</dd>${r.subject ? html`<dt>Assunto</dt><dd>${r.subject}</dd>` : ''}
        <dt>Descrição</dt><dd>${r.problem_description}</dd><dt>Investimento</dt><dd>${r.budget_range || '—'}</dd>
        <dt>Prazo</dt><dd>${r.deadline || '—'}</dd><dt>Enviada em</dt><dd>${dateTime(r.created_at)}</dd><dt>Atualizada em</dt><dd>${dateTime(r.updated_at)}</dd></dl>`,
      footer: html`<button class="btn btn-ghost" data-close>Fechar</button>`
    });
  };
  view.querySelector('tbody')?.addEventListener('click', (e) => { const tr = e.target.closest('tr'); if (tr) open(tr.dataset.id); });
  view.querySelector('tbody')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const tr = e.target.closest('tr'); if (tr) open(tr.dataset.id); } });
}

/* ================================================================== */
/* PROPOSTAS                                                           */
/* ================================================================== */
async function viewProposals(view, id, stale) {
  if (id) return viewProposal(view, id, stale);
  mount(view, skeletonCards(3));
  const rows = await q(db('proposals').select('id, number, title, status, total, valid_until, sent_at, delivery_days').order('sent_at', { ascending: false }));
  if (stale()) return;
  mount(view, html`
    <div class="page-head"><div><h2>Propostas e orçamentos</h2><p>Consulte valores, condições e responda às propostas enviadas pela CaioSystem.</p></div></div>
    ${unlinkedNotice()}
    ${rows.length ? html`<div class="entity-grid">${rows.map((p) => html`
      <a class="entity-card" href="#propostas/${p.id}">
        <div class="top"><div><div class="cell-sub">${p.number}</div><h3>${p.title}</h3></div>${badge(PROPOSAL_STATUS, p.status)}</div>
        <div class="h3">${money(p.total)}</div>
        <div class="meta"><span>${icon('calendar')} Enviada ${date(p.sent_at)}</span>${p.valid_until ? html`<span>${icon('clock')} Válida até ${date(p.valid_until)}</span>` : ''}${p.delivery_days ? html`<span>${icon('target')} ${p.delivery_days} dias</span>` : ''}</div>
      </a>`)}</div>`
      : emptyState({ iconName: 'file-text', title: 'Nenhuma proposta recebida', text: 'Quando nossa equipe enviar uma proposta, ela aparecerá aqui para sua análise e aprovação.' })}`);
}

async function viewProposal(view, id, stale) {
  mount(view, skeletonLines(8));
  let p = await q(db('proposals').select('*, proposal_items(*), proposal_events(*)').eq('id', id).maybeSingle());
  if (stale()) return;
  if (!p) { mount(view, emptyState({ iconName: 'file-text', title: 'Proposta não encontrada', action: html`<a class="btn btn-ghost btn-sm" href="#propostas">Voltar</a>` })); return; }
  if (p.status === 'sent') {
    await rpc('mark_proposal_viewed', { p_proposal_id: id }).catch(() => null);
    p = await q(db('proposals').select('*, proposal_items(*), proposal_events(*)').eq('id', id).single());
    refreshCounts();
  }
  const items = [...p.proposal_items].sort((a, b) => a.sort_order - b.sort_order);
  const events = [...p.proposal_events].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const canRespond = ['sent', 'viewed'].includes(p.status);
  const expired = p.valid_until && new Date(`${p.valid_until}T23:59:59`) < new Date();

  mount(view, html`
    <div><a class="back-link" href="#propostas">${icon('arrow-left')} Propostas</a>
      <div class="detail-head"><div><div class="cell-sub">${p.number}</div><h2>${p.title}</h2></div>${badge(PROPOSAL_STATUS, p.status)}</div></div>
    ${canRespond && !expired ? html`<div class="form-alert info">${icon('info')}<div>Esta proposta aguarda a sua resposta${p.valid_until ? html` até <strong>${date(p.valid_until)}</strong>` : ''}. Você pode aprovar, solicitar alterações ou recusar.</div></div>` : ''}
    ${canRespond && expired ? html`<div class="form-alert warning">${icon('alert-triangle')}<div>O prazo de validade desta proposta terminou. Envie uma mensagem para solicitar uma proposta atualizada.</div></div>` : ''}
    <div class="panel-grid">
      <div class="stack">
        ${p.summary ? html`<div class="panel"><div class="panel-head"><h3>Resumo</h3></div><div class="panel-body pre-line">${p.summary}</div></div>` : ''}
        ${p.scope ? html`<div class="panel"><div class="panel-head"><h3>Escopo</h3></div><div class="panel-body pre-line">${p.scope}</div></div>` : ''}
        <div class="panel"><div class="panel-head"><h3>Itens e valores</h3></div><div class="panel-body flush">
          <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Descrição</th><th class="num">Qtd.</th><th class="num">Valor unit.</th><th class="num">Total</th></tr></thead>
          <tbody>${items.map((i) => html`<tr><td>${i.description}</td><td class="num">${Number(i.quantity)}</td><td class="num">${money(i.unit_price)}</td><td class="num">${money(i.total)}</td></tr>`)}</tbody></table></div>
          <div class="panel-body"><div class="totals"><div><span>Subtotal</span><span>${money(p.subtotal)}</span></div>
            ${Number(p.discount) ? html`<div><span>Desconto</span><span>− ${money(p.discount)}</span></div>` : ''}
            <div class="grand"><span>Total</span><span>${money(p.total)}</span></div></div></div>
        </div></div>
      </div>
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Condições comerciais</h3></div><div class="panel-body"><dl class="dl" style="grid-template-columns:1fr">
          <dt>Prazo de entrega</dt><dd>${p.delivery_days ? `${p.delivery_days} dias` : 'A definir'}</dd>
          <dt>Validade</dt><dd>${p.valid_until ? date(p.valid_until) : 'Não informada'}</dd>
          <dt>Pagamento</dt><dd>${p.payment_terms || 'A combinar'}</dd>
          ${p.conditions ? html`<dt>Outras condições</dt><dd>${p.conditions}</dd>` : ''}
        </dl></div></div>
        ${canRespond && !expired ? html`<div class="panel"><div class="panel-head"><h3>Sua resposta</h3></div><div class="panel-body stack">
          <button type="button" class="btn btn-success btn-block" data-act="approve">${icon('check')} Aprovar proposta</button>
          <button type="button" class="btn btn-ghost btn-block" data-act="changes">${icon('edit')} Solicitar alterações</button>
          <button type="button" class="btn btn-danger btn-block" data-act="reject">${icon('x')} Recusar</button>
        </div></div>` : ''}
        ${p.client_response_note ? html`<div class="panel"><div class="panel-head"><h3>Sua observação</h3></div><div class="panel-body pre-line">${p.client_response_note}</div></div>` : ''}
        <div class="panel"><div class="panel-head"><h3>Histórico</h3></div><div class="panel-body"><div class="timeline">
          ${events.map((ev, i) => html`<div class="timeline-item ${i === events.length - 1 ? 'is-current' : ''}"><div class="what">${PROPOSAL_EVENT[ev.action] || ev.action}</div><div class="when">${dateTime(ev.created_at)}</div>${ev.note ? html`<div class="note">${ev.note}</div>` : ''}</div>`)}
        </div></div></div>
      </div>
    </div>`);

  view.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => respond(p, b.dataset.act, b)));
}

async function respond(p, action, btn) {
  let note = null;
  if (action === 'approve') {
    const ok = await confirmDialog({ title: 'Aprovar proposta', message: `Confirma a aprovação da proposta ${p.number} no valor de ${money(p.total)}?\nNossa equipe dará sequência ao projeto e entrará em contato.`, confirmText: 'Aprovar' });
    if (!ok) return;
  } else if (action === 'changes') {
    note = await confirmDialog({ title: 'Solicitar alterações', message: 'Descreva o que gostaria de ajustar na proposta.', confirmText: 'Enviar solicitação', input: { label: 'Alterações desejadas', required: true, minLength: 5, requiredMessage: 'Descreva as alterações (mínimo de 5 caracteres).' } });
    if (note === null) return;
  } else {
    note = await confirmDialog({ title: 'Recusar proposta', message: 'Se quiser, conte o motivo. Isso nos ajuda a melhorar.', confirmText: 'Recusar proposta', danger: true, input: { label: 'Motivo (opcional)' } });
    if (note === null) return;
  }
  setLoading(btn, true);
  try {
    await rpc('respond_proposal', { p_proposal_id: p.id, p_action: action, p_note: note || null });
    toast.success(action === 'approve' ? 'Proposta aprovada! Obrigado pela confiança.' : action === 'changes' ? 'Solicitação de alterações enviada.' : 'Resposta registrada.');
    refreshCounts();
    router.render();
  } catch (err) {
    toast.error(friendlyError(err));
    setLoading(btn, false);
  }
}

/* ================================================================== */
/* PROJETOS                                                            */
/* ================================================================== */
async function viewProjects(view, id, stale) {
  if (id) return viewProject(view, id, stale);
  mount(view, skeletonCards(3));
  const rows = await q(db('projects').select('id, name, status, progress, start_date, due_date').order('created_at', { ascending: false }));
  if (stale()) return;
  mount(view, html`
    <div class="page-head"><div><h2>Projetos</h2><p>Acompanhe etapas, progresso e atualizações dos seus projetos.</p></div></div>
    ${unlinkedNotice()}
    ${rows.length ? html`<div class="entity-grid">${rows.map(projectCard)}</div>`
      : emptyState({ iconName: 'briefcase', title: 'Nenhum projeto contratado', text: 'Assim que uma proposta for aprovada, o projeto aparecerá aqui.' })}`);
}

async function viewProject(view, id, stale) {
  mount(view, skeletonLines(8));
  const p = await q(db('projects').select('*, project_stages(*), project_tasks(*), project_updates(*)').eq('id', id).maybeSingle());
  if (stale()) return;
  if (!p) { mount(view, emptyState({ iconName: 'briefcase', title: 'Projeto não encontrado', action: html`<a class="btn btn-ghost btn-sm" href="#projetos">Voltar</a>` })); return; }
  const files = await q(db('attachments').select('*').eq('project_id', id).eq('bucket', 'project-files').order('created_at', { ascending: false }));
  if (stale()) return;
  const stages = [...p.project_stages].sort((a, b) => a.sort_order - b.sort_order);
  const updates = [...p.project_updates].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const tasks = p.project_tasks;

  mount(view, html`
    <div><a class="back-link" href="#projetos">${icon('arrow-left')} Projetos</a>
      <div class="detail-head"><h2>${p.name}</h2>${badge(PROJECT_STATUS, p.status)}</div></div>
    <div class="kpi-grid">
      <div class="kpi"><span class="label">${icon('activity')} Progresso</span><span class="value">${p.progress}%</span><div class="progress"><span style="width:${Number(p.progress) || 0}%"></span></div></div>
      <div class="kpi"><span class="label">${icon('calendar')} Início</span><span class="value" style="font-size:1.2rem">${date(p.start_date)}</span></div>
      <div class="kpi"><span class="label">${icon('target')} Previsão de entrega</span><span class="value" style="font-size:1.2rem">${date(p.due_date)}</span></div>
      <div class="kpi"><span class="label">${icon('layers')} Etapas concluídas</span><span class="value">${stages.filter((s) => s.status === 'done').length}/${stages.length}</span></div>
    </div>
    ${p.description ? html`<div class="panel"><div class="panel-head"><h3>Descrição</h3></div><div class="panel-body pre-line">${p.description}</div></div>` : ''}
    <div class="panel-grid">
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Etapas</h3></div><div class="panel-body">
          ${stages.length ? html`<div class="stage-list">${stages.map((s) => html`<div class="stage ${s.status}"><span class="dot">${icon('check')}</span>
            <div class="grow"><strong>${s.name}</strong>${s.description ? html`<div class="cell-sub">${s.description}</div>` : ''}</div>
            <div class="center">${badge(STAGE_STATUS, s.status)}${s.due_date ? html`<div class="cell-sub mt-1">${date(s.due_date)}</div>` : ''}</div></div>`)}</div>`
            : html`<p class="muted">As etapas serão definidas pela equipe em breve.</p>`}
        </div></div>
        ${tasks.length ? html`<div class="panel"><div class="panel-head"><h3>Atividades</h3></div><div class="list">
          ${tasks.map((t) => html`<div class="list-item">${icon(t.status === 'done' ? 'check-circle' : 'clock')}<div class="grow"><div class="title">${t.title}</div>${t.due_date ? html`<div class="sub">Prazo ${date(t.due_date)}</div>` : ''}</div>${badge(TASK_STATUS, t.status)}</div>`)}
        </div></div>` : ''}
      </div>
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Atualizações</h3></div><div class="panel-body">
          ${updates.length ? html`<div class="timeline">${updates.map((u, i) => html`<div class="timeline-item ${i === 0 ? 'is-current' : ''}"><div class="what">${u.title}</div><div class="when">${dateTime(u.created_at)}</div><div class="note">${u.content}</div></div>`)}</div>`
            : html`<p class="muted">Nenhuma atualização publicada ainda.</p>`}
        </div></div>
        <div class="panel"><div class="panel-head"><h3>Arquivos do projeto</h3><a class="link small" href="#arquivos">Enviar arquivo</a></div>
          ${files.length ? html`<div class="list">${files.map(fileRow)}</div>` : html`<div class="panel-body"><p class="muted">Nenhum arquivo disponível.</p></div>`}
        </div>
      </div>
    </div>`);
  bindDownloads(view);
}

function fileRow(f) {
  return html`<div class="list-item">${icon('file')}<div class="grow"><div class="title">${f.file_name}</div><div class="sub">${fileSize(f.size_bytes)} · ${dateTime(f.created_at)}${f.uploaded_by === state.profile.id ? ' · enviado por você' : ''}</div></div>
    <button type="button" class="btn btn-ghost btn-sm" data-download="${f.path}" data-bucket="${f.bucket}">${icon('download')} Abrir</button></div>`;
}
function bindDownloads(root) {
  root.querySelectorAll('[data-download]').forEach((b) => b.addEventListener('click', async () => {
    try { await openPrivateFile(b.dataset.bucket, b.dataset.download); } catch (err) { toast.error(friendlyError(err)); }
  }));
}

/* ================================================================== */
/* ARQUIVOS                                                            */
/* ================================================================== */
async function viewFiles(view, _p, stale) {
  mount(view, skeletonLines(6));
  const [files, projects] = await Promise.all([
    q(db('attachments').select('*, projects(name)').eq('bucket', 'project-files').order('created_at', { ascending: false })),
    q(db('projects').select('id, name').order('created_at', { ascending: false }))
  ]);
  if (stale()) return;
  const maxMB = CONFIG.uploads.projectMaxMB;
  mount(view, html`
    <div class="page-head"><div><h2>Arquivos</h2><p>Documentos disponibilizados pela equipe e arquivos enviados por você.</p></div></div>
    ${unlinkedNotice()}
    ${state.clientId ? html`<div class="panel"><div class="panel-head"><h3>Enviar arquivo</h3></div><div class="panel-body">
      <form class="form" id="upload-form" novalidate>
        <div class="form-row">
          <div class="field"><label for="up-file">Arquivo (até ${maxMB} MB)</label><input class="input" type="file" id="up-file" name="file" accept="${DOC_ACCEPT}"><span class="field-error"></span></div>
          <div class="field"><label for="up-project">Projeto relacionado</label><select class="select" id="up-project" name="project_id"><option value="">Geral</option>${projects.map((p) => html`<option value="${p.id}">${p.name}</option>`)}</select></div>
        </div>
        <div><button class="btn btn-primary" type="submit">${icon('upload')} Enviar</button></div>
      </form></div></div>` : ''}
    <div class="panel"><div class="panel-head"><h3>Arquivos disponíveis</h3></div>
      ${files.length ? html`<div class="list">${files.map((f) => html`<div class="list-item">${icon('file')}<div class="grow"><div class="title">${f.file_name}</div><div class="sub">${f.projects?.name || 'Geral'} · ${fileSize(f.size_bytes)} · ${dateTime(f.created_at)}${f.uploaded_by === state.profile.id ? ' · enviado por você' : ''}</div></div>
        <button type="button" class="btn btn-ghost btn-sm" data-download="${f.path}" data-bucket="${f.bucket}">${icon('download')} Abrir</button></div>`)}</div>`
        : html`<div class="panel-body">${emptyState({ iconName: 'folder', title: 'Nenhum arquivo ainda', text: 'Documentos, entregas e materiais do projeto aparecerão aqui.' })}</div>`}
    </div>`);
  bindDownloads(view);

  const form = $('#upload-form', view);
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = form.file.files[0];
    const errEl = form.file.closest('.field');
    if (!file) { errEl.classList.add('has-error'); errEl.querySelector('.field-error').textContent = 'Selecione um arquivo.'; return; }
    const err = checkFile(file, { maxMB });
    if (err) { errEl.classList.add('has-error'); errEl.querySelector('.field-error').textContent = err; return; }
    errEl.classList.remove('has-error');
    const btn = form.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      const path = await uploadFile('project-files', `${state.clientId}/uploads`, file);
      await q(db('attachments').insert({
        bucket: 'project-files', path, file_name: file.name, mime_type: file.type, size_bytes: file.size,
        client_id: state.clientId, project_id: form.project_id.value || null
      }));
      toast.success('Arquivo enviado. Nossa equipe foi notificada.');
      router.render();
    } catch (error) {
      toast.error(friendlyError(error));
      setLoading(btn, false);
    }
  });
}

/* ================================================================== */
/* MENSAGENS (Realtime)                                                */
/* ================================================================== */
let chatState = null;

function subscribeMessages() {
  if (!state.clientId) return;
  supabase.channel(`messages:${state.clientId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `client_id=eq.${state.clientId}` }, (payload) => {
      const m = payload.new;
      if (chatState && state.route === 'mensagens') {
        if (!chatState.ids.has(m.id)) appendMessage(m);
        if (m.from_staff) rpc('mark_messages_read', { p_client_id: state.clientId }).then(refreshCounts).catch(() => null);
      } else if (m.from_staff) refreshCounts();
    })
    .subscribe();
}

function messageHtml(m) {
  const mine = m.sender_id === state.profile.id;
  return html`<div class="msg ${mine ? 'mine' : 'theirs'}">${m.body}<time>${mine ? 'Você' : 'CaioSystem'} · ${dateTime(m.created_at)}</time></div>`;
}
function appendMessage(m) {
  chatState.ids.add(m.id);
  const box = chatState.box;
  box.querySelector('.empty-state')?.remove();
  box.insertAdjacentHTML('beforeend', messageHtml(m).toString());
  box.scrollTop = box.scrollHeight;
}

async function viewMessages(view, _p, stale) {
  chatState = null;
  if (!state.clientId) { mount(view, html`<div class="page-head"><h2>Mensagens</h2></div>${unlinkedNotice()}`); return; }
  mount(view, skeletonLines(6));
  const msgs = await q(db('messages').select('*').eq('client_id', state.clientId).order('created_at', { ascending: true }).limit(300));
  if (stale()) return;
  mount(view, html`
    <div class="page-head"><div><h2>Mensagens</h2><p>Converse diretamente com a equipe da CaioSystem.</p></div></div>
    <div class="panel chat">
      <div class="chat-messages" id="chat-box" aria-live="polite">
        ${msgs.length ? msgs.map(messageHtml) : emptyState({ iconName: 'message', title: 'Nenhuma mensagem ainda', text: 'Envie sua primeira mensagem para a nossa equipe.' })}
      </div>
      <form class="chat-form" id="chat-form">
        <label for="chat-input" class="sr-only">Mensagem</label>
        <textarea class="textarea" id="chat-input" name="body" maxlength="4000" placeholder="Escreva sua mensagem… (Enter envia, Shift+Enter quebra linha)" required></textarea>
        <button class="btn btn-primary" type="submit" aria-label="Enviar mensagem">${icon('send')}</button>
      </form>
    </div>`);
  chatState = { box: $('#chat-box'), ids: new Set(msgs.map((m) => m.id)) };
  chatState.box.scrollTop = chatState.box.scrollHeight;
  rpc('mark_messages_read', { p_client_id: state.clientId }).then(refreshCounts).catch(() => null);

  const form = $('#chat-form');
  const input = $('#chat-input');
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = input.value.trim();
    if (!body) return;
    const btn = form.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      const m = await q(db('messages').insert({ client_id: state.clientId, body }).select().single());
      input.value = '';
      if (!chatState.ids.has(m.id)) appendMessage(m);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setLoading(btn, false);
      input.focus();
    }
  });
}

/* ================================================================== */
/* NOTIFICAÇÕES                                                        */
/* ================================================================== */
async function viewNotifications(view, _p, stale) {
  mount(view, skeletonLines(6));
  const rows = await q(db('notifications').select('*').eq('user_id', state.profile.id).order('created_at', { ascending: false }).limit(100));
  if (stale()) return;
  mount(view, html`
    <div class="page-head"><div><h2>Notificações</h2><p>Avisos sobre solicitações, propostas, projetos e mensagens.</p></div>
      ${rows.some((n) => !n.read_at) ? html`<button class="btn btn-ghost btn-sm" id="read-all">${icon('check')} Marcar todas como lidas</button>` : ''}</div>
    <div class="panel">${rows.length ? html`<div class="list">${rows.map((n) => html`
      <a class="list-item is-clickable" href="${/^#[a-z0-9/_-]*$/i.test(n.link || '') ? n.link : '#inicio'}" data-id="${n.id}">
        ${icon(n.read_at ? 'bell' : 'alert-circle')}<div class="grow"><div class="title">${n.title}</div><div class="sub">${n.body || ''} · ${relativeTime(n.created_at)}</div></div>
        ${n.read_at ? '' : html`<span class="badge badge-orange">Nova</span>`}</a>`)}</div>`
      : html`<div class="panel-body">${emptyState({ iconName: 'bell', title: 'Nenhuma notificação' })}</div>`}</div>`);
  $('#read-all', view)?.addEventListener('click', async () => {
    try { await rpc('mark_notifications_read', { p_ids: null }); router.render(); } catch (err) { toast.error(friendlyError(err)); }
  });
  view.querySelectorAll('[data-id]').forEach((a) => a.addEventListener('click', () => rpc('mark_notifications_read', { p_ids: [a.dataset.id] }).catch(() => null)));
}

/* ================================================================== */
/* PERFIL                                                              */
/* ================================================================== */
async function viewProfile(view) {
  const p = state.profile;
  mount(view, html`
    <div class="page-head"><div><h2>Meu perfil</h2><p>Mantenha seus dados de contato atualizados.</p></div></div>
    <div class="panel-grid even">
      <div class="panel"><div class="panel-head"><h3>Dados pessoais</h3></div><div class="panel-body">
        <form class="form" id="profile-form" novalidate>
          <div class="field"><label for="pf-name">Nome completo</label><input class="input" id="pf-name" name="full_name" maxlength="120" value="${p.full_name || ''}"><span class="field-error"></span></div>
          <div class="field"><label for="pf-email">E-mail</label><input class="input" id="pf-email" value="${p.email}" disabled><span class="field-hint">Para alterar o e-mail de acesso, fale com a nossa equipe.</span></div>
          <div class="form-row">
            <div class="field"><label for="pf-phone">Telefone / WhatsApp</label><input class="input" id="pf-phone" name="phone" maxlength="20" value="${p.phone ? maskPhone(p.phone) : ''}"><span class="field-error"></span></div>
            <div class="field"><label for="pf-company">Empresa</label><input class="input" id="pf-company" name="company" maxlength="120" value="${p.company || ''}"></div>
          </div>
          <div><button class="btn btn-primary" type="submit">Salvar alterações</button></div>
        </form></div></div>
      <div class="panel"><div class="panel-head"><h3>Alterar senha</h3></div><div class="panel-body">
        <form class="form" id="password-form" novalidate>
          <div class="field"><label for="pw-new">Nova senha</label><input class="input" type="password" id="pw-new" name="password" autocomplete="new-password" maxlength="72"><span class="field-hint">Mínimo de 8 caracteres, com letras e números.</span><span class="field-error"></span></div>
          <div class="field"><label for="pw-confirm">Confirmar nova senha</label><input class="input" type="password" id="pw-confirm" name="password2" autocomplete="new-password" maxlength="72"><span class="field-error"></span></div>
          <div><button class="btn btn-ghost" type="submit">${icon('lock')} Atualizar senha</button></div>
        </form></div></div>
    </div>`);

  const pf = $('#profile-form');
  liveClear(pf);
  pf.phone.addEventListener('input', (e) => { e.target.value = maskPhone(e.target.value); });
  pf.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(pf, { full_name: [v.required, v.min(3)], phone: [v.phone] })) return;
    const btn = pf.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      const d = formToObject(pf);
      const updated = await q(db('profiles').update({ full_name: d.full_name, phone: d.phone || null, company: d.company || null }).eq('id', p.id).select().single());
      state.profile = updated;
      clearProfileCache();
      $('.sidebar-user .meta strong').textContent = updated.full_name;
      toast.success('Perfil atualizado.');
    } catch (err) { toast.error(friendlyError(err)); } finally { setLoading(btn, false); }
  });

  const pw = $('#password-form');
  liveClear(pw);
  pw.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(pw, { password: [v.required, v.password], password2: [v.required, (val) => val === pw.password.value || 'As senhas não conferem.'] })) return;
    const btn = pw.querySelector('[type=submit]');
    setLoading(btn, true);
    try { await updatePassword(pw.password.value); pw.reset(); toast.success('Senha atualizada com sucesso.'); }
    catch (err) { toast.error(friendlyError(err)); } finally { setLoading(btn, false); }
  });
}
