/**
 * Visualizador de imagens em tela cheia (lightbox).
 * Mostra a foto inteira (sem cortes), com legenda, contador, setas,
 * teclado (← → Esc) e gesto de deslizar no celular. Funciona por cima de
 * um modal aberto: as teclas são tratadas aqui primeiro e não fecham o modal.
 */
import { html, mount } from './dom.js';
import { icon } from './icons.js';

/**
 * @param {{src: string, caption?: string, alt?: string}[]} images
 * @param {number} start índice inicial
 */
export function openLightbox(images, start = 0) {
  const list = images.filter((i) => i && i.src);
  if (!list.length) return;
  let index = Math.min(Math.max(start, 0), list.length - 1);
  const lastFocus = document.activeElement;
  const many = list.length > 1;

  const box = document.createElement('div');
  box.className = 'lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Visualizar imagem');
  mount(box, html`
    <div class="lightbox-top">
      <span class="lightbox-count" aria-live="polite"></span>
      <button type="button" class="lightbox-btn" data-lb="close" aria-label="Fechar">${icon('x')}</button>
    </div>
    <figure class="lightbox-stage">
      <img class="lightbox-img" alt="">
      <figcaption class="lightbox-caption"></figcaption>
    </figure>
    ${many ? html`
      <button type="button" class="lightbox-btn lightbox-nav prev" data-lb="prev" aria-label="Imagem anterior">${icon('chevron-left')}</button>
      <button type="button" class="lightbox-btn lightbox-nav next" data-lb="next" aria-label="Próxima imagem">${icon('chevron-right')}</button>` : ''}`);

  const img = box.querySelector('.lightbox-img');
  const caption = box.querySelector('.lightbox-caption');
  const count = box.querySelector('.lightbox-count');

  const show = (i) => {
    index = (i + list.length) % list.length;
    const item = list[index];
    img.classList.remove('is-loaded');
    img.onload = () => img.classList.add('is-loaded');
    img.src = item.src;
    img.alt = item.alt || item.caption || '';
    caption.textContent = item.caption || '';
    caption.hidden = !item.caption;
    count.textContent = many ? `${index + 1} / ${list.length}` : '';
    if (img.complete) img.classList.add('is-loaded');
  };

  const close = () => {
    box.remove();
    window.removeEventListener('keydown', onKey, true);
    if (!document.querySelector('.modal-backdrop, .lightbox')) document.body.style.overflow = '';
    lastFocus?.focus?.();
  };

  const onKey = (e) => {
    const handled = { Escape: close, ArrowLeft: () => many && show(index - 1), ArrowRight: () => many && show(index + 1) }[e.key];
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); handled(); return; }
    if (e.key === 'Tab') {
      const btns = [...box.querySelectorAll('button')];
      const pos = btns.indexOf(document.activeElement);
      e.preventDefault(); e.stopImmediatePropagation();
      btns[(pos + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
    }
  };

  box.addEventListener('click', (e) => {
    const action = e.target.closest('[data-lb]')?.dataset.lb;
    if (action === 'close') close();
    else if (action === 'prev') show(index - 1);
    else if (action === 'next') show(index + 1);
    else if (e.target === box || e.target.classList.contains('lightbox-stage')) close();
  });

  // Deslizar para os lados no celular
  let startX = null;
  box.addEventListener('touchstart', (e) => { startX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (startX === null || !many) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
    startX = null;
  });

  window.addEventListener('keydown', onKey, true);
  document.body.appendChild(box);
  document.body.style.overflow = 'hidden';
  show(index);
  box.querySelector('[data-lb="close"]').focus();
}
