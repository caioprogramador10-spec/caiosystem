/**
 * Layout das páginas públicas: header, menu mobile, footer, botão de
 * WhatsApp, animações de entrada, Google Analytics opcional e aviso de
 * configuração (somente em ambiente local).
 */
import { CONFIG, isSupabaseConfigured } from '../config.js';
import { html, mount, raw, $, $$, safeUrl } from './dom.js';
import { icon, logoMark } from './icons.js';
import { themeToggleButton, initThemeToggles } from './theme.js';
import { initSpotlight } from './effects.js';
import { url, getSession, getProfile, homeFor } from './auth.js';
import { whatsappLink } from './format.js';

const NAV = [
  { page: 'home', label: 'Início', href: 'index.html' },
  { page: 'servicos', label: 'Serviços', href: 'pages/servicos.html' },
  { page: 'sobre', label: 'Sobre', href: 'pages/sobre.html' },
  { page: 'portfolio', label: 'Portfólio', href: 'pages/portfolio.html' },
  { page: 'contato', label: 'Contato', href: 'pages/contato.html' }
];

export function logo(sub = true) {
  return html`<a href="${url('index.html')}" class="logo" aria-label="CaioSystem — página inicial">
    ${logoMark()}
    <span><span class="logo-text"><span class="c1">Caio</span><span class="c2">System</span></span>${sub ? html`<span class="logo-sub">Tecnologia &amp; Soluções</span>` : ''}</span>
  </a>`;
}

function renderHeader() {
  const host = $('[data-header]');
  if (!host) return;
  const current = document.body.dataset.page;
  const links = NAV.map((n) => html`<a href="${url(n.href)}" ${raw(n.page === current ? 'aria-current="page"' : '')}>${n.label}</a>`);
  const mlinks = NAV.map((n) => html`<a class="nav-link" href="${url(n.href)}" ${raw(n.page === current ? 'aria-current="page"' : '')}>${n.label}</a>`);

  mount(host, html`
    <a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
    <header class="site-header" id="site-header">
      <div class="container">
        ${logo()}
        <nav class="main-nav" aria-label="Navegação principal">${links}</nav>
        <div class="header-actions">
          <a class="btn btn-ghost btn-sm btn-desktop" href="${url('pages/login.html')}" data-account-link>${icon('user')} <span data-account-label>Área do cliente</span></a>
          <a class="btn btn-accent btn-sm btn-header-cta" href="${url('pages/orcamento.html')}">Solicitar orçamento</a>
          ${themeToggleButton({ className: 'btn btn-ghost btn-icon btn-sm theme-toggle-header' })}
          <button class="menu-toggle" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="mobile-nav">${icon('menu')}</button>
        </div>
      </div>
    </header>
    <nav class="mobile-nav" id="mobile-nav" aria-label="Menu mobile">
      ${mlinks}
      <a class="btn btn-ghost btn-block" href="${url('pages/login.html')}" data-account-link>${icon('user')} <span data-account-label>Área do cliente</span></a>
      <a class="btn btn-accent btn-block" href="${url('pages/orcamento.html')}">Solicitar orçamento</a>
      <a class="btn btn-ghost btn-block" href="${url('pages/acompanhar.html')}">${icon('search')} Acompanhar solicitação</a>
      ${themeToggleButton({ withLabel: true, className: 'btn btn-ghost btn-block' })}
    </nav>`);
  initThemeToggles(host);
  initSpotlight();

  const header = $('#site-header');
  const toggle = $('.menu-toggle');
  const mobile = $('#mobile-nav');
  const setOpen = (open) => {
    // O menu abre logo abaixo do cabeçalho, mesmo com um aviso acima dele.
    if (open) mobile.style.top = `${Math.max(0, Math.round(header.getBoundingClientRect().bottom))}px`;
    mobile.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    mount(toggle, icon(open ? 'x' : 'menu'));
  };
  toggle.addEventListener('click', () => setOpen(!mobile.classList.contains('is-open')));
  mobile.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mobile.classList.contains('is-open')) { setOpen(false); toggle.focus(); } });
  window.addEventListener('resize', () => { if (window.innerWidth > 1024) setOpen(false); });

  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 10);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  updateAccountLinks();
}

/** Se o usuário já estiver logado, o botão leva direto ao painel correto. */
async function updateAccountLinks() {
  try {
    const session = await getSession();
    if (!session) return;
    const profile = await getProfile();
    if (!profile || profile.is_blocked) return;
    $$('[data-account-link]').forEach((a) => { a.href = homeFor(profile); });
    $$('[data-account-label]').forEach((s) => { s.textContent = profile.role === 'client' ? 'Minha conta' : 'Painel'; });
  } catch { /* mantém o link padrão para o login */ }
}

function renderFooter() {
  const host = $('[data-footer]');
  if (!host) return;
  const c = CONFIG.company;
  const wa = whatsappLink(c.whatsapp, CONFIG.whatsappMessage);
  const socials = Object.entries(c.socials || {}).filter(([, v]) => safeUrl(v));
  const socialNames = { instagram: 'Instagram', linkedin: 'LinkedIn', github: 'GitHub', facebook: 'Facebook', youtube: 'YouTube' };

  mount(host, html`
    <footer class="site-footer">
      <div class="container">
        <div class="footer-grid">
          <div class="footer-col">
            ${logo()}
            <p class="muted small mt-2">${c.slogan} Sistemas, aplicativos, automações e integrações para empresas de todo o Brasil.</p>
            ${socials.length ? html`<div class="social-links">${socials.map(([k, v]) => html`<a href="${safeUrl(v)}" target="_blank" rel="noopener noreferrer" aria-label="${socialNames[k] || k}">${icon(k)}</a>`)}</div>` : ''}
          </div>
          <div class="footer-col">
            <h4>Navegação</h4>
            <ul>
              ${NAV.map((n) => html`<li><a href="${url(n.href)}">${n.label}</a></li>`)}
            </ul>
          </div>
          <div class="footer-col">
            <h4>Clientes</h4>
            <ul>
              <li><a href="${url('pages/orcamento.html')}">Solicitar orçamento</a></li>
              <li><a href="${url('pages/acompanhar.html')}">Acompanhar solicitação</a></li>
              <li><a href="${url('pages/login.html')}">Área do cliente</a></li>
              <li><a href="${url('pages/cadastro.html')}">Criar conta</a></li>
              <li><a href="${url('pages/privacidade.html')}">Política de privacidade</a></li>
            </ul>
          </div>
          <div class="footer-col">
            <h4>Contato</h4>
            <ul class="footer-contact">
              ${c.email ? html`<li>${icon('mail')}<a href="mailto:${c.email}">${c.email}</a></li>` : ''}
              ${wa ? html`<li>${icon('whatsapp')}<a href="${wa}" target="_blank" rel="noopener noreferrer">${c.phoneDisplay || 'WhatsApp'}</a></li>` : ''}
              ${c.businessHours ? html`<li>${icon('clock')}<span>${c.businessHours}</span></li>` : ''}
              ${c.address ? html`<li>${icon('map-pin')}<span>${c.address}</span></li>` : ''}
              <li>${icon('send')}<a href="${url('pages/contato.html')}">Formulário de contato</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} ${c.fullName}.${c.document ? ` CNPJ ${c.document}.` : ''} Todos os direitos reservados.</span>
          <span>${c.slogan}</span>
        </div>
      </div>
    </footer>
    ${wa ? html`<a class="whatsapp-float" href="${wa}" target="_blank" rel="noopener noreferrer" aria-label="Conversar no WhatsApp">${icon('whatsapp')}</a>` : ''}`);
}

/** Animações de entrada ao rolar a página. */
export function initReveal(root = document) {
  const els = $$('.reveal:not(.is-visible)', root);
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('is-visible')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  els.forEach((e) => io.observe(e));
}

/** Google Analytics 4 — carregado somente se configurado. */
function initAnalytics() {
  const id = CONFIG.gaMeasurementId;
  if (!id || !/^G-[A-Z0-9]+$/i.test(id)) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id, { anonymize_ip: true });
}

/** Registra um evento no GA (no-op se não configurado). */
export function track(event, params = {}) {
  if (typeof window.gtag === 'function') window.gtag('event', event, params);
}

/** Aviso visível apenas em localhost quando faltam configurações. */
function devBanner() {
  const local = ['localhost', '127.0.0.1', ''].includes(location.hostname) || location.hostname.endsWith('.localhost');
  if (!local || isSupabaseConfigured) return;
  const el = document.createElement('div');
  el.className = 'dev-banner';
  mount(el, html`Ambiente local: Supabase não configurado. Preencha <code>supabaseUrl</code> e <code>supabaseAnonKey</code> em <code>js/config.js</code> para ativar formulários, login e painéis.`);
  document.body.prepend(el);
}

export function initLayout() {
  devBanner();
  renderHeader();
  renderFooter();
  initReveal();
  initAnalytics();
}
