/**
 * Estrutura compartilhada da área do cliente e do painel administrativo:
 * sidebar, topbar, notificações (Supabase Realtime) e roteamento por hash.
 */
import { html, mount, $, $$ } from './dom.js';
import { icon, logoMark } from './icons.js';
import { themeToggleButton, initThemeToggles } from './theme.js';
import { toast } from './ui.js';
import { relativeTime, initials } from './format.js';
import { supabase, friendlyError } from './supabase.js';
import { signOut, url } from './auth.js';
import { ROLE, label } from './status.js';

/**
 * @param {object} o
 * @param {object} o.profile perfil logado
 * @param {Array<{group?:string, id:string, label:string, icon:string}>} o.nav itens do menu
 * @param {string} o.areaLabel ex.: "Área do cliente"
 */
export function renderShell({ profile, nav, areaLabel }) {
  const app = $('#app');
  mount(app, html`
    <div class="app">
      <aside class="sidebar" id="sidebar" aria-label="Menu ${areaLabel}">
        <a href="${url('index.html')}" class="logo" aria-label="CaioSystem — site">${logoMark()}<span><span class="logo-text"><span class="c1">Caio</span><span class="c2">System</span></span><span class="logo-sub">${areaLabel}</span></span></a>
        <nav class="side-nav" id="side-nav">
          ${nav.map((n) => n.group
            ? html`<div class="sidebar-label">${n.group}</div>`
            : html`<a href="#${n.id}" data-route="${n.id}">${icon(n.icon)}<span>${n.label}</span><span class="count" data-count="${n.id}" hidden></span></a>`)}
        </nav>
        <div class="sidebar-user">
          <span class="avatar">${initials(profile.full_name || profile.email)}</span>
          <div class="meta"><strong>${profile.full_name || 'Usuário'}</strong><span>${label(ROLE, profile.role)} · ${profile.email}</span></div>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" id="btn-logout" aria-label="Sair" title="Sair">${icon('logout')}</button>
        </div>
      </aside>
      <div class="sidebar-overlay" id="sidebar-overlay"></div>
      <div class="app-main">
        <header class="topbar">
          <div class="flex items-center topbar-title">
            <button type="button" class="btn btn-ghost btn-icon sidebar-toggle" id="sidebar-toggle" aria-label="Abrir menu" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
            <h1 id="page-title">${areaLabel}</h1>
          </div>
          <div class="actions">
            ${themeToggleButton()}
            <a class="btn btn-ghost btn-sm" href="${url('index.html')}" title="Ir para o site">${icon('globe')}<span class="sr-only">Site</span></a>
            <div class="relative">
              <button type="button" class="btn btn-ghost btn-icon notif-btn" id="notif-btn" aria-label="Notificações" aria-expanded="false">${icon('bell')}<span class="notif-dot" id="notif-dot" hidden></span></button>
              <div class="notif-panel" id="notif-panel" hidden></div>
            </div>
          </div>
        </header>
        <main class="app-content" id="view" tabindex="-1"></main>
      </div>
    </div>`);

  initThemeToggles(app);

  // Sidebar mobile
  const sidebar = $('#sidebar');
  const overlay = $('#sidebar-overlay');
  const toggle = $('#sidebar-toggle');
  const setOpen = (open) => {
    sidebar.classList.toggle('is-open', open);
    overlay.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('is-open')));
  overlay.addEventListener('click', () => setOpen(false));
  $('#side-nav').addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  $('#btn-logout').addEventListener('click', signOut);

  // Fecha o menu lateral com Esc (no celular ele cobre a tela).
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sidebar.classList.contains('is-open')) setOpen(false); });

  const view = $('#view');
  stackTablesOnMobile(view);
  return { view };
}

/**
 * No celular, as tabelas viram cartões empilhados (CSS em responsive.css,
 * classe "stack"). Aqui só copiamos o texto de cada cabeçalho para o
 * atributo data-label das células, que o CSS mostra como rótulo.
 */
function labelTable(table) {
  const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
  if (!heads.length) return;
  table.classList.add('stack');
  table.closest('.table-wrap')?.classList.add('stack');
  for (const row of table.querySelectorAll('tbody tr')) {
    [...row.children].forEach((td, i) => { if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i] || ''); });
  }
}

function stackTablesOnMobile(root) {
  const run = () => root.querySelectorAll('table.table').forEach(labelTable);
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; run(); });
  }).observe(root, { childList: true, subtree: true });
  run();
}

/** Atualiza contador ao lado de um item do menu. */
export function setNavCount(id, n) {
  const el = document.querySelector(`[data-count="${id}"]`);
  if (!el) return;
  el.hidden = !n;
  el.textContent = n > 99 ? '99+' : String(n);
}

/* ------------------------------------------------------------------ */
/* Roteador por hash: #rota  ou  #rota/parametro                       */
/* ------------------------------------------------------------------ */
export function createRouter(routes, { fallback, titles = {} }) {
  const view = $('#view');
  let renderId = 0;

  async function render() {
    const [route, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
    const name = routes[route] ? route : fallback;
    const param = rest.join('/') || null;
    $$('#side-nav a').forEach((a) => a.classList.toggle('is-active', a.dataset.route === name));
    $('#page-title').textContent = titles[name] || '';
    document.title = `${titles[name] || 'Painel'} — CaioSystem`;
    const id = ++renderId;
    try {
      await routes[name](view, param, () => id !== renderId);
    } catch (err) {
      console.error(err);
      if (id === renderId) {
        mount(view, html`<div class="empty-state error-state" role="alert">${icon('alert-circle')}<h3>Não foi possível carregar</h3><p>${friendlyError(err)}</p>
          <button type="button" class="btn btn-ghost btn-sm" id="retry-view">${icon('refresh')} Tentar novamente</button></div>`);
        $('#retry-view')?.addEventListener('click', render);
      }
    }
    view.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
  window.addEventListener('hashchange', render);
  return { render, go: (hash) => { if (location.hash === hash) render(); else location.hash = hash; } };
}

/* ------------------------------------------------------------------ */
/* Notificações (Supabase Realtime)                                    */
/* ------------------------------------------------------------------ */
export function initNotifications(profile, { onNew } = {}) {
  if (!supabase) return;
  const btn = $('#notif-btn');
  const panel = $('#notif-panel');
  const dot = $('#notif-dot');
  let items = [];

  const unread = () => items.filter((n) => !n.read_at).length;
  function paint() {
    const u = unread();
    dot.hidden = !u;
    dot.textContent = u > 9 ? '9+' : String(u);
    mount(panel, html`
      <header><strong>Notificações</strong>${u ? html`<button type="button" class="btn btn-ghost btn-xs" id="notif-read-all">Marcar todas como lidas</button>` : ''}</header>
      ${items.length ? items.map((n) => html`
        <div class="notif-item ${n.read_at ? '' : 'is-unread'}" role="button" tabindex="0" data-id="${n.id}" data-link="${n.link || ''}">
          <strong>${n.title}</strong>${n.body ? html`<span>${n.body}</span>` : ''}<time>${relativeTime(n.created_at)}</time>
        </div>`) : html`<div class="empty-state" style="border:0">${icon('bell')}<p>Nenhuma notificação por enquanto.</p></div>`}`);
  }

  async function load() {
    const { data, error } = await supabase.from('notifications').select('*').eq('user_id', profile.id)
      .order('created_at', { ascending: false }).limit(30);
    if (!error) { items = data; paint(); }
  }

  async function markRead(ids) {
    const { error } = await supabase.rpc('mark_notifications_read', { p_ids: ids });
    if (error) { toast.error(friendlyError(error)); return; }
    const now = new Date().toISOString();
    items = items.map((n) => (!ids || ids.includes(n.id) ? { ...n, read_at: n.read_at || now } : n));
    paint();
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = !panel.hidden;
    btn.setAttribute('aria-expanded', String(!panel.hidden));
  });
  document.addEventListener('click', (e) => { if (!panel.hidden && !e.target.closest('#notif-panel')) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
  panel.addEventListener('click', (e) => {
    if (e.target.closest('#notif-read-all')) { markRead(null); return; }
    const item = e.target.closest('.notif-item');
    if (!item) return;
    markRead([item.dataset.id]);
    panel.hidden = true;
    if (/^#[a-z0-9/_-]*$/i.test(item.dataset.link)) location.hash = item.dataset.link;
  });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.notif-item')) e.target.click(); });

  load();
  supabase.channel(`notifications:${profile.id}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, (payload) => {
      items = [payload.new, ...items].slice(0, 30);
      paint();
      toast.info(payload.new.body || '', { title: payload.new.title });
      onNew?.(payload.new);
    })
    .subscribe();
}

/** Tela exibida quando o Supabase não está configurado. */
export function renderNotConfigured() {
  mount($('#app'), html`<div class="gate"><div class="card">
    ${logoMark('logo-mark')}
    <h1 class="h3">Plataforma em configuração</h1>
    <p class="muted">Esta área depende do Supabase. Preencha <code>supabaseUrl</code> e <code>supabaseAnonKey</code> em <code>js/config.js</code> e execute <code>database/schema.sql</code> no seu projeto Supabase.</p>
    <a class="btn btn-primary" href="${url('index.html')}">Voltar ao site</a></div></div>`);
}
