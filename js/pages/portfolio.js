/** Portfólio público: projetos publicados pelo administrador. */
import { initLayout } from '../core/layout.js';
import { html, mount, $, safeUrl, qs } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { skeletonCards, emptyState, errorState, openModal } from '../core/ui.js';
import { fetchPortfolio } from '../core/content.js';
import { isSupabaseConfigured } from '../core/supabase.js';

initLayout();

const grid = $('#portfolio-grid');
const filters = $('#filters');
let items = [];
let current = 'Todos';

function renderGrid() {
  const list = current === 'Todos' ? items : items.filter((p) => p.category === current);
  mount(grid, html`${list.map((p) => html`
    <button type="button" class="card card-hover portfolio-card" data-slug="${p.slug}" style="text-align:left;color:inherit">
      <div class="thumb">${safeUrl(p.cover_url) ? html`<img src="${safeUrl(p.cover_url)}" alt="" loading="lazy">` : icon('image')}</div>
      <div class="body">
        <div class="flex flex-wrap"><span class="badge badge-purple no-dot">${p.category}</span>${p.is_featured ? html`<span class="badge badge-orange no-dot">Destaque</span>` : ''}</div>
        <h2 class="card-title">${p.title}</h2>
        <p>${p.summary}</p>
        <div class="tags">${(p.technologies || []).slice(0, 4).map((t) => html`<span class="tag">${t}</span>`)}</div>
      </div>
    </button>`)}`);
}

function renderFilters() {
  const cats = ['Todos', ...new Set(items.map((p) => p.category))];
  if (cats.length <= 2) { filters.hidden = true; return; }
  mount(filters, html`${cats.map((c) => html`<button type="button" class="filter-btn" aria-pressed="${c === current}" data-cat="${c}">${c}</button>`)}`);
}

function openProject(p) {
  const images = [...(p.portfolio_images || [])].sort((a, b) => a.sort_order - b.sort_order);
  openModal({
    title: p.title,
    size: 'lg',
    body: html`
      ${safeUrl(p.cover_url) ? html`<img class="case-cover" src="${safeUrl(p.cover_url)}" alt="Imagem do projeto ${p.title}">` : ''}
      <div class="flex flex-wrap mb-2"><span class="badge badge-purple no-dot">${p.category}</span>${p.client_name ? html`<span class="badge badge-gray no-dot">Cliente: ${p.client_name}</span>` : ''}</div>
      <p class="lead mb-2">${p.summary}</p>
      ${p.description ? html`<div class="case-section"><h4>Sobre o projeto</h4><p class="pre-line">${p.description}</p></div>` : ''}
      ${p.problem ? html`<div class="case-section"><h4>Problema resolvido</h4><p class="pre-line">${p.problem}</p></div>` : ''}
      ${p.solution ? html`<div class="case-section"><h4>Solução desenvolvida</h4><p class="pre-line">${p.solution}</p></div>` : ''}
      ${p.result && p.result_verified ? html`<div class="case-section"><h4>Resultado alcançado</h4><p class="pre-line">${p.result}</p></div>` : ''}
      ${(p.technologies || []).length ? html`<div class="case-section"><h4>Tecnologias utilizadas</h4><div class="tags">${p.technologies.map((t) => html`<span class="tag">${t}</span>`)}</div></div>` : ''}
      ${images.length ? html`<div class="case-section"><h4>Galeria</h4><div class="gallery">${images.filter((i) => safeUrl(i.image_url)).map((i) => html`<figure><img src="${safeUrl(i.image_url)}" alt="${i.caption || p.title}" loading="lazy">${i.caption ? html`<figcaption>${i.caption}</figcaption>` : ''}</figure>`)}</div></div>` : ''}`,
    footer: html`${safeUrl(p.project_url) ? html`<a class="btn btn-ghost" href="${safeUrl(p.project_url)}" target="_blank" rel="noopener noreferrer">${icon('external-link')} Visitar projeto</a>` : ''}
      <a class="btn btn-accent" href="orcamento.html">Quero um projeto assim</a>`
  });
  history.replaceState(null, '', `?projeto=${encodeURIComponent(p.slug)}`);
}

filters.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  current = b.dataset.cat;
  renderFilters();
  renderGrid();
});
grid.addEventListener('click', (e) => {
  const card = e.target.closest('[data-slug]');
  if (card) openProject(items.find((p) => p.slug === card.dataset.slug));
});

async function load() {
  mount(grid, skeletonCards(3));
  try {
    items = await fetchPortfolio();
    if (!items.length) {
      grid.style.display = 'block';
      mount(grid, emptyState({
        iconName: 'briefcase',
        title: isSupabaseConfigured ? 'Novos projetos em breve' : 'Portfólio em configuração',
        text: 'Estamos preparando a apresentação dos nossos projetos. Enquanto isso, conheça nossos serviços ou conte-nos o seu desafio.',
        action: html`<a class="btn btn-accent" href="orcamento.html">Solicitar orçamento</a>`
      }));
      return;
    }
    renderFilters();
    renderGrid();
    const slug = qs('projeto');
    const target = slug && items.find((p) => p.slug === slug);
    if (target) openProject(target);
  } catch (err) {
    grid.style.display = 'block';
    mount(grid, errorState('Não foi possível carregar o portfólio agora.', true));
    $('[data-retry]', grid)?.addEventListener('click', () => { grid.style.display = ''; load(); });
  }
}
load();
