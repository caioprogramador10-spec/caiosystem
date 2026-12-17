/** Página inicial: serviços, portfólio em destaque e depoimentos reais. */
import { initLayout, initReveal } from '../core/layout.js';
import { html, mount, $, safeUrl } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { skeletonCards } from '../core/ui.js';
import { fetchServices, fetchPortfolio, fetchTestimonials } from '../core/content.js';
import { url } from '../core/auth.js';

initLayout();

async function renderServices() {
  const grid = $('#services-grid');
  mount(grid, skeletonCards(6));
  const { items } = await fetchServices();
  mount(grid, html`${items.map((s, i) => html`
    <article class="card card-hover service-card reveal ${i % 3 ? `reveal-delay-${i % 3}` : ''}">
      <div class="icon-badge ${i % 4 === 3 ? 'warm' : ''}">${icon(s.icon)}</div>
      <span class="category">${s.category}</span>
      <h3 class="card-title">${s.title}</h3>
      <p>${s.short_description}</p>
      <a class="link-arrow" href="${url(`pages/servicos.html#${s.slug}`)}">Saiba mais ${icon('arrow-right')}</a>
    </article>`)}`);
  initReveal(grid);
}

async function renderPortfolio() {
  try {
    const items = (await fetchPortfolio({ limit: 6 })).slice(0, 3);
    if (!items.length) return;
    mount($('#portfolio-grid'), html`${items.map((p) => html`
      <a class="card card-hover portfolio-card" href="${url(`pages/portfolio.html?projeto=${encodeURIComponent(p.slug)}`)}">
        <div class="thumb">${safeUrl(p.cover_url) ? html`<img class="thumb-bg" src="${safeUrl(p.cover_url)}" alt="" aria-hidden="true" loading="lazy"><img class="thumb-img" src="${safeUrl(p.cover_url)}" alt="${p.title}" loading="lazy">` : icon('image')}</div>
        <div class="body">
          <div class="flex flex-wrap"><span class="badge badge-purple no-dot">${p.category}</span></div>
          <h3 class="card-title">${p.title}</h3>
          <p>${p.summary}</p>
        </div>
      </a>`)}`);
    $('#portfolio').hidden = false;
  } catch (err) {
    console.warn('[CaioSystem] Portfólio indisponível:', err.message);
  }
}

async function renderTestimonials() {
  try {
    const items = await fetchTestimonials(3);
    if (!items.length) return;
    mount($('#testimonials-grid'), html`${items.map((t) => html`
      <figure class="card testimonial">
        ${t.rating ? html`<div class="stars" aria-label="${t.rating} de 5 estrelas">${Array.from({ length: t.rating }, () => icon('star', 'icon-fill'))}</div>` : ''}
        <blockquote>“${t.content}”</blockquote>
        <figcaption class="author"><strong>${t.author_name}</strong><span>${[t.author_role, t.company].filter(Boolean).join(' · ')}</span></figcaption>
      </figure>`)}`);
    $('#depoimentos').hidden = false;
  } catch (err) {
    console.warn('[CaioSystem] Depoimentos indisponíveis:', err.message);
  }
}

renderServices();
renderPortfolio();
renderTestimonials();
