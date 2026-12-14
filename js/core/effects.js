/**
 * Efeito de luz que acompanha o cursor nos cartões (variáveis --mx/--my,
 * usadas em css/premium.css). Só ativa em telas com mouse e quando o
 * usuário não pediu redução de movimento. Não altera conteúdo.
 */
const SELECTOR = '.card-hover, .about-point, .process-step, .value-item';

export function initSpotlight() {
  if (typeof window === 'undefined' || !window.matchMedia) return;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let frame = 0;
  let last = null;
  document.addEventListener('pointermove', (e) => {
    last = e;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const el = last.target instanceof Element ? last.target.closest(SELECTOR) : null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${last.clientX - r.left}px`);
      el.style.setProperty('--my', `${last.clientY - r.top}px`);
    });
  }, { passive: true });
}
