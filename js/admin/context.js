/**
 * Estado e utilitários compartilhados pelos módulos do painel admin.
 * Lembrete: estas verificações são apenas de interface. Toda permissão é
 * validada no banco (funções is_staff()/is_admin() + RLS).
 */
import { html, mount, $ } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { q, db } from '../core/data.js';

export const ctx = {
  profile: null,
  get isAdmin() { return this.profile?.role === 'admin'; },
  router: null
};

export const PAGE_SIZE = 20;

/** Componente de paginação simples. */
export function pagination(container, { page, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  mount(container, html`<div class="pagination">
    <span>${total} registro(s) · página ${page} de ${pages}</span>
    <div class="flex">
      <button type="button" class="btn btn-ghost btn-xs" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${icon('arrow-left')} Anterior</button>
      <button type="button" class="btn btn-ghost btn-xs" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>Próxima ${icon('arrow-right')}</button>
    </div></div>`);
  container.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => onChange(Number(b.dataset.p))));
}

/** Lista de clientes para selects (cache curto). */
let clientsCache = null;
export async function clientOptions(force = false) {
  if (!clientsCache || force) {
    clientsCache = await q(db('clients').select('id, name, company, email').order('name'));
  }
  return clientsCache;
}
export const invalidateClients = () => { clientsCache = null; };

/** Escapa termos de busca para o filtro ilike do PostgREST. */
export function searchTerm(text) {
  return String(text || '').trim().replace(/[%,()*]/g, ' ').slice(0, 80);
}

/** Cabeçalho padrão de página. */
export function pageHead(title, subtitle, actions = '') {
  return html`<div class="page-head"><div><h2>${title}</h2>${subtitle ? html`<p>${subtitle}</p>` : ''}</div>${actions ? html`<div class="flex flex-wrap">${actions}</div>` : ''}</div>`;
}

/** Lê um formulário do modal (valores vazios → null). */
export function readForm(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.type === 'file' || el.disabled) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value.trim() === '' ? null : el.value.trim();
  }
  return out;
}

export const byId = (id) => $(`#${id}`);
