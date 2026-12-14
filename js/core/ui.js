/**
 * Componentes de interface: toasts, modais, confirmações, estados de
 * carregamento, vazios e de erro.
 */
import { html, mount, raw } from './dom.js';
import { icon } from './icons.js';

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */
let toastRegion;
function region() {
  if (!toastRegion) {
    toastRegion = document.createElement('div');
    toastRegion.className = 'toast-region';
    toastRegion.setAttribute('role', 'status');
    toastRegion.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastRegion);
  }
  return toastRegion;
}

const TOAST_ICONS = { success: 'check-circle', error: 'alert-circle', info: 'info', warning: 'alert-triangle' };

export function toast(message, type = 'info', { title = '', timeout = 5000 } = {}) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  mount(el, html`${icon(TOAST_ICONS[type] || 'info')}
    <div class="toast-body">${title ? html`<div class="toast-title">${title}</div>` : ''}${message}</div>
    <button class="toast-close" type="button" aria-label="Fechar notificação">${icon('x')}</button>`);
  const close = () => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 250);
  };
  el.querySelector('.toast-close').addEventListener('click', close);
  region().appendChild(el);
  if (timeout) setTimeout(close, timeout);
  return close;
}
toast.success = (m, o) => toast(m, 'success', o);
toast.error = (m, o) => toast(m, 'error', { timeout: 7000, ...o });
toast.info = (m, o) => toast(m, 'info', o);
toast.warning = (m, o) => toast(m, 'warning', o);

/* ------------------------------------------------------------------ */
/* Modais                                                              */
/* ------------------------------------------------------------------ */
/**
 * Abre um modal acessível.
 * @param {object} opts { title, body (html), footer (html), size: ''|'lg'|'xl', onClose }
 * @returns {{ el: HTMLElement, body: HTMLElement, close: Function }}
 */
export function openModal({ title, body = '', footer = '', size = '', onClose } = {}) {
  const lastFocus = document.activeElement;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const titleId = `modal-title-${Math.random().toString(36).slice(2, 8)}`;
  mount(backdrop, html`
    <div class="modal ${size ? `modal-${size}` : ''}" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <div class="modal-header">
        <h2 id="${titleId}">${title}</h2>
        <button class="modal-close" type="button" aria-label="Fechar">${icon('x')}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? html`<div class="modal-footer">${footer}</div>` : ''}
    </div>`);
  document.body.appendChild(backdrop);
  document.body.style.overflow = 'hidden';

  const modal = backdrop.querySelector('.modal');
  const close = () => {
    backdrop.remove();
    if (!document.querySelector('.modal-backdrop')) document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    lastFocus?.focus?.();
    onClose?.();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') trapFocus(e, modal);
  };
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelector('.modal-close').addEventListener('click', close);
  backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));

  setTimeout(() => {
    const first = modal.querySelector('input:not([type=hidden]), select, textarea, button:not(.modal-close)');
    (first || modal.querySelector('.modal-close')).focus();
  }, 30);

  return { el: modal, body: modal.querySelector('.modal-body'), footer: modal.querySelector('.modal-footer'), close };
}

function trapFocus(e, container) {
  const items = Array.from(container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'))
    .filter((el) => el.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

/** Confirmação. Resolve true/false. Com `input`, resolve o texto digitado (ou null). */
export function confirmDialog({ title = 'Confirmar', message = '', confirmText = 'Confirmar', cancelText = 'Cancelar', danger = false, input = null } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const m = openModal({
      title,
      body: html`<p class="muted pre-line">${message}</p>
        ${input ? html`<div class="field mt-2">
          <label for="confirm-input">${input.label}${input.required ? html` <span class="req">*</span>` : ''}</label>
          <textarea id="confirm-input" class="textarea" maxlength="${input.maxLength || 3000}" placeholder="${input.placeholder || ''}"></textarea>
          <span class="field-error">${input.requiredMessage || 'Preencha este campo.'}</span>
        </div>` : ''}`,
      footer: html`<button type="button" class="btn btn-ghost" data-act="cancel">${cancelText}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok">${confirmText}</button>`,
      onClose: () => finish(input ? null : false)
    });
    m.el.querySelector('[data-act=cancel]').addEventListener('click', () => { finish(input ? null : false); m.close(); });
    m.el.querySelector('[data-act=ok]').addEventListener('click', () => {
      if (input) {
        const ta = m.el.querySelector('#confirm-input');
        const v = ta.value.trim();
        if (input.required && v.length < (input.minLength || 1)) {
          ta.closest('.field').classList.add('has-error');
          ta.focus();
          return;
        }
        finish(v);
      } else finish(true);
      m.close();
    });
  });
}

/* ------------------------------------------------------------------ */
/* Estados                                                             */
/* ------------------------------------------------------------------ */
export function setLoading(button, loading = true) {
  if (!button) return;
  button.classList.toggle('is-loading', loading);
  button.disabled = loading;
  button.setAttribute('aria-busy', loading ? 'true' : 'false');
}

export function skeletonCards(count = 3, cls = 'skeleton-card') {
  return raw(Array.from({ length: count }, () => `<div class="skeleton ${cls}" aria-hidden="true"></div>`).join(''));
}
export function skeletonLines(count = 4) {
  const widths = ['', 'w-80', 'w-60', 'w-40'];
  return raw(`<div aria-busy="true" aria-label="Carregando">${Array.from({ length: count }, (_, i) => `<div class="skeleton skeleton-line ${widths[i % 4]}"></div>`).join('')}</div>`);
}

export function emptyState({ iconName = 'folder', title = 'Nada por aqui ainda', text = '', action = '' } = {}) {
  return html`<div class="empty-state">${icon(iconName)}<h3>${title}</h3>${text ? html`<p>${text}</p>` : ''}${action}</div>`;
}

export function errorState(message = 'Não foi possível carregar as informações.', retry = false) {
  return html`<div class="empty-state error-state" role="alert">${icon('alert-circle')}
    <h3>Algo deu errado</h3><p>${message}</p>
    ${retry ? html`<button type="button" class="btn btn-ghost btn-sm" data-retry>${icon('refresh')} Tentar novamente</button>` : ''}</div>`;
}

/** Copia texto para a área de transferência com feedback. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copiado para a área de transferência.');
  } catch {
    toast.error('Não foi possível copiar automaticamente.');
  }
}
