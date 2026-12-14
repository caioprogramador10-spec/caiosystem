/** Página de serviços: detalhes completos de cada serviço. */
import { initLayout, initReveal } from '../core/layout.js';
import { html, mount, $, $$ } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { skeletonCards } from '../core/ui.js';
import { fetchServices } from '../core/content.js';

initLayout();

const list = $('#services-list');
const nav = $('#services-nav');
mount(list, skeletonCards(3));

const { items } = await fetchServices();

mount(nav, html`${items.map((s) => html`<a href="#${s.slug}">${s.title}</a>`)}`);
mount(list, html`${items.map((s, i) => html`
  <article class="card service-detail reveal" id="${s.slug}">
    <header>
      <div class="icon-badge ${i % 4 === 3 ? 'warm' : ''}">${icon(s.icon)}</div>
      <div>
        <span class="eyebrow">${s.category}</span>
        <h2 class="h3 mt-1">${s.title}</h2>
      </div>
    </header>
    <p class="desc">${s.description}</p>
    <div class="service-columns">
      <div>
        <h4>Problemas que resolve</h4>
        <ul class="check-list warn">${(s.problems || []).map((p) => html`<li>${icon('alert-circle')}<span>${p}</span></li>`)}</ul>
      </div>
      <div>
        <h4>Benefícios</h4>
        <ul class="check-list">${(s.benefits || []).map((b) => html`<li>${icon('check-circle')}<span>${b}</span></li>`)}</ul>
      </div>
    </div>
    <div class="service-meta">
      <div><h4>Público indicado</h4><p>${s.audience}</p></div>
      <div><h4>Tecnologias utilizadas</h4><div class="tags">${(s.technologies || []).map((t) => html`<span class="tag">${t}</span>`)}</div></div>
    </div>
    <a class="btn btn-accent" href="orcamento.html?servico=${encodeURIComponent(s.slug)}">Solicitar orçamento deste serviço ${icon('arrow-right')}</a>
  </article>`)}`);
initReveal(list);

// Destaca no menu lateral o serviço visível.
const links = $$('a', nav);
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${en.target.id}`));
  });
}, { rootMargin: '-40% 0px -55% 0px' });
$$('.service-detail', list).forEach((el) => io.observe(el));

// Rola até o serviço informado na URL (após a renderização dinâmica).
if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
