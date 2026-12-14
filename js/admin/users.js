/**
 * Usuários e permissões (somente administradores) + logs de atividade.
 * A troca de função/bloqueio é validada no banco (trigger protect_profile):
 * só administradores alteram, e ninguém altera a própria função.
 */
import { html, mount, $, debounce } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, skeletonLines, emptyState, confirmDialog } from '../core/ui.js';
import { dateTime, initials } from '../core/format.js';
import { ROLE, badge } from '../core/status.js';
import { CONFIG } from '../config.js';
import { friendlyError, requireSupabase, functionError } from '../core/supabase.js';
import { db } from '../core/data.js';
import { ctx, pageHead, pagination, PAGE_SIZE, searchTerm } from './context.js';

const userFilters = { search: '', role: '', page: 1 };

export async function viewUsers(view, _p, stale) {
  if (!ctx.isAdmin) { mount(view, emptyState({ iconName: 'lock', title: 'Acesso restrito', text: 'Somente administradores gerenciam usuários.' })); return; }
  mount(view, html`
    ${pageHead('Usuários e permissões', 'Defina funções (cliente, equipe, administrador) e bloqueie acessos. Você não pode alterar a sua própria função.')}
    <div class="toolbar">
      <input class="input search" type="search" id="us-search" placeholder="Buscar por nome ou e-mail" value="${userFilters.search}" aria-label="Buscar usuários">
      <select class="select" id="us-role" aria-label="Função"><option value="">Todas as funções</option>${Object.entries(ROLE).map(([k, [l]]) => html`<option value="${k}" ${userFilters.role === k ? 'selected' : ''}>${l}</option>`)}</select>
    </div>
    <div class="panel"><div id="users-table">${skeletonLines(6)}</div><div id="users-pages"></div></div>`);

  const load = async () => {
    const from = (userFilters.page - 1) * PAGE_SIZE;
    let query = db('profiles').select('id, email, full_name, company, role, is_blocked, created_at', { count: 'exact' }).order('created_at', { ascending: false }).range(from, from + PAGE_SIZE - 1);
    if (userFilters.role) query = query.eq('role', userFilters.role);
    const term = searchTerm(userFilters.search);
    if (term) query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);
    const { data: rows, count, error } = await query;
    if (error) throw error;
    if (stale()) return;
    mount($('#users-table'), rows.length ? html`<div class="table-wrap"><table class="table">
      <thead><tr><th>Usuário</th><th>Função</th><th>Situação</th><th>Cadastro</th><th class="text-right">Ações</th></tr></thead>
      <tbody>${rows.map((u) => {
        const self = u.id === ctx.profile.id;
        return html`<tr>
          <td><div class="flex items-center"><span class="avatar">${initials(u.full_name || u.email)}</span><div><strong>${u.full_name || '—'}</strong>${self ? html` <span class="badge badge-gray no-dot">você</span>` : ''}<div class="cell-sub">${u.email}${u.company ? ` · ${u.company}` : ''}</div></div></div></td>
          <td>${self ? badge(ROLE, u.role) : html`<select class="select input-sm" data-role="${u.id}" aria-label="Função de ${u.email}" style="width:auto">${Object.entries(ROLE).map(([k, [l]]) => html`<option value="${k}" ${u.role === k ? 'selected' : ''}>${l}</option>`)}</select>`}</td>
          <td>${u.is_blocked ? html`<span class="badge badge-red">Bloqueado</span>` : html`<span class="badge badge-green">Ativo</span>`}</td>
          <td>${dateTime(u.created_at)}</td>
          <td class="text-right">${self ? '' : html`<button class="btn btn-ghost btn-xs" data-block="${u.id}">${icon(u.is_blocked ? 'check' : 'ban')} ${u.is_blocked ? 'Desbloquear' : 'Bloquear'}</button>`}</td>
        </tr>`;
      })}</tbody></table></div>` : html`<div class="panel-body">${emptyState({ iconName: 'users', title: 'Nenhum usuário encontrado' })}</div>`);
    pagination($('#users-pages'), { page: userFilters.page, total: count || 0, onChange: (p) => { userFilters.page = p; load(); } });

    view.querySelectorAll('[data-role]').forEach((sel) => {
      const original = sel.value;
      sel.addEventListener('change', async () => {
        const u = rows.find((x) => x.id === sel.dataset.role);
        const ok = await confirmDialog({
          title: 'Alterar função',
          message: `Alterar ${u.email} para "${ROLE[sel.value][0]}"? ${sel.value !== 'client' ? 'Essa pessoa terá acesso ao painel administrativo.' : 'Essa pessoa perderá o acesso ao painel administrativo.'}`,
          confirmText: 'Alterar', danger: sel.value === 'admin'
        });
        if (!ok) { sel.value = original; return; }
        try { await updateProfile(u.id, { role: sel.value }); toast.success('Função atualizada.'); load(); } catch (err) { sel.value = original; toast.error(friendlyError(err)); }
      });
    });
    view.querySelectorAll('[data-block]').forEach((b) => b.addEventListener('click', async () => {
      const u = rows.find((x) => x.id === b.dataset.block);
      const block = !u.is_blocked;
      const ok = await confirmDialog({
        title: block ? 'Bloquear usuário' : 'Desbloquear usuário',
        message: block ? `${u.email} não conseguirá mais acessar a plataforma.` : `${u.email} voltará a ter acesso.`,
        confirmText: block ? 'Bloquear' : 'Desbloquear', danger: block
      });
      if (!ok) return;
      try {
        await updateProfile(u.id, { is_blocked: block });
        toast.success(block ? 'Usuário bloqueado.' : 'Usuário desbloqueado.');
        syncAuthBan(u.id, block);
        load();
      } catch (err) { toast.error(friendlyError(err)); }
    }));
  };

  $('#us-search').addEventListener('input', debounce((e) => { userFilters.search = e.target.value; userFilters.page = 1; load(); }, 350));
  $('#us-role').addEventListener('change', (e) => { userFilters.role = e.target.value; userFilters.page = 1; load(); });
  await load();
}

async function updateProfile(id, data) {
  const { data: rows, error } = await db('profiles').update(data).eq('id', id).select('id');
  if (error) throw error;
  if (!rows?.length) throw new Error('Sem permissão para alterar este usuário.');
}

/**
 * Bloqueio no Supabase Auth (encerra sessões e impede novo login) via Edge Function
 * "admin-users", que usa a chave service_role somente no servidor.
 * O bloqueio no perfil já impede o uso da plataforma pelas regras do banco.
 */
async function syncAuthBan(userId, block) {
  try {
    const { error } = await requireSupabase().functions.invoke(CONFIG.functions.adminUsers, { body: { action: block ? 'ban' : 'unban', user_id: userId } });
    if (error) throw error;
  } catch (err) {
    const { notDeployed, message } = await functionError(err);
    toast.warning(notDeployed
      ? 'Bloqueio salvo no perfil. Para encerrar também as sessões ativas, publique a Edge Function "admin-users" (veja o README).'
      : `Bloqueio salvo no perfil, mas o Supabase Auth não foi atualizado: ${message}`, { timeout: 9000 });
  }
}

/* ================================================================== */
/* LOGS DE ATIVIDADE                                                   */
/* ================================================================== */
const ACTION_LABEL = { insert: 'criou', update: 'alterou', delete: 'excluiu', invite: 'convidou', ban: 'bloqueou no Auth', unban: 'desbloqueou no Auth' };
const ENTITY_LABEL = {
  clients: 'cliente', leads: 'lead', proposals: 'proposta', projects: 'projeto', services: 'serviço',
  portfolio: 'portfólio', profiles: 'perfil', proposal: 'proposta', lead: 'lead', auth: 'usuário'
};
const logFilters = { entity: '', page: 1 };

export async function viewLogs(view, _p, stale) {
  mount(view, html`
    ${pageHead('Logs de atividade', 'Registro automático das operações feitas no banco (gerado por triggers, não pode ser editado).')}
    <div class="toolbar"><select class="select" id="lg-entity" aria-label="Tipo de registro"><option value="">Todos os tipos</option>
      ${['clients', 'leads', 'proposals', 'projects', 'services', 'portfolio', 'profiles'].map((k) => html`<option value="${k}" ${logFilters.entity === k ? 'selected' : ''}>${ENTITY_LABEL[k]}</option>`)}</select></div>
    <div class="panel"><div id="logs-table">${skeletonLines(8)}</div><div id="logs-pages"></div></div>`);

  const load = async () => {
    const from = (logFilters.page - 1) * PAGE_SIZE;
    let query = db('activity_logs').select('id, action, entity_type, entity_id, details, created_at, profiles:actor_id(full_name, email)', { count: 'exact' })
      .order('created_at', { ascending: false }).range(from, from + PAGE_SIZE - 1);
    if (logFilters.entity) query = query.eq('entity_type', logFilters.entity);
    const { data: rows, count, error } = await query;
    if (error) throw error;
    if (stale()) return;
    mount($('#logs-table'), rows.length ? html`<div class="table-wrap"><table class="table">
      <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Detalhes</th></tr></thead>
      <tbody>${rows.map((r) => html`<tr>
        <td>${dateTime(r.created_at)}</td>
        <td>${r.profiles?.full_name || r.profiles?.email || html`<span class="muted">Sistema / visitante</span>`}</td>
        <td>${ACTION_LABEL[r.action] || r.action} ${ENTITY_LABEL[r.entity_type] || r.entity_type}</td>
        <td class="cell-sub">${r.details?.changed ? `Campos: ${r.details.changed.join(', ')}` : Object.keys(r.details || {}).length ? JSON.stringify(r.details).slice(0, 160) : '—'}</td>
      </tr>`)}</tbody></table></div>` : html`<div class="panel-body">${emptyState({ iconName: 'history', title: 'Nenhum registro' })}</div>`);
    pagination($('#logs-pages'), { page: logFilters.page, total: count || 0, onChange: (p) => { logFilters.page = p; load(); } });
  };
  $('#lg-entity').addEventListener('change', (e) => { logFilters.entity = e.target.value; logFilters.page = 1; load(); });
  await load();
}
