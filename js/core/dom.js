/**
 * Utilitários de DOM com proteção contra XSS.
 *
 * Toda interpolação em html`...` é escapada automaticamente. Para inserir
 * HTML confiável (ex.: outro template ou um ícone SVG interno) use raw().
 */
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'`]/g, (c) => ESCAPES[c]);
}

class SafeHTML {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

/** Marca uma string como HTML confiável (use apenas com conteúdo gerado pelo próprio código). */
export const raw = (value) => new SafeHTML(String(value ?? ''));

function renderValue(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof SafeHTML) return v.value;
  if (Array.isArray(v)) return v.map(renderValue).join('');
  return escapeHtml(v);
}

/** Template literal seguro. */
export function html(strings, ...values) {
  let out = '';
  strings.forEach((str, i) => {
    out += str;
    if (i < values.length) out += renderValue(values[i]);
  });
  return new SafeHTML(out);
}

/** Substitui o conteúdo de um elemento por um template seguro. */
export function mount(el, template) {
  if (!el) return;
  el.innerHTML = template instanceof SafeHTML ? template.value : escapeHtml(template);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Permite apenas URLs http(s), relativas ou mailto/tel. Bloqueia javascript:, data:, etc. */
export function safeUrl(url) {
  const value = String(url ?? '').trim();
  if (!value) return '';
  if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
  if (/^[./#?]/.test(value) || /^[a-z0-9-]+\.html/i.test(value)) return value;
  return '';
}

/** Remove tags e caracteres de controle de textos digitados pelo usuário. */
export function sanitizeText(value, max = 5000) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}

/** Lê os campos de um formulário como objeto, já sanitizados. */
export function formToObject(form) {
  const data = {};
  new FormData(form).forEach((value, key) => {
    if (value instanceof File) return;
    data[key] = sanitizeText(value);
  });
  return data;
}

/** Atraso para debounce de buscas. */
export function debounce(fn, wait = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

/** Parâmetro da URL atual. */
export const qs = (name) => new URLSearchParams(location.search).get(name);
