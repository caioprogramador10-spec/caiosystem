/**
 * Alternância entre modo escuro (padrão) e modo claro.
 * O tema inicial é aplicado por js/theme-init.js; aqui ficam o botão e a troca.
 */
import { raw } from './dom.js';
import { icon } from './icons.js';

const KEY = 'caiosystem-theme';

export function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

export function setTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem(KEY, t); } catch { /* armazenamento bloqueado: vale só nesta página */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f5f6fb' : '#050816');
  document.querySelectorAll('[data-theme-toggle]').forEach(updateButton);
}

function updateButton(btn) {
  const light = currentTheme() === 'light';
  const label = light ? 'Ativar modo escuro' : 'Ativar modo claro';
  btn.setAttribute('aria-label', label);
  btn.setAttribute('title', label);
  btn.setAttribute('aria-pressed', String(light));
  const text = btn.querySelector('[data-theme-label]');
  if (text) text.textContent = light ? 'Modo escuro' : 'Modo claro';
}

/** HTML do botão. withLabel mostra também o texto (usado no menu do celular). */
export function themeToggleButton({ withLabel = false, className = 'btn btn-ghost btn-icon btn-sm' } = {}) {
  return raw(`<button type="button" class="${className} theme-toggle" data-theme-toggle>`
    + `${icon('moon', 'icon-moon')}${icon('sun', 'icon-sun')}`
    + `${withLabel ? '<span data-theme-label>Modo claro</span>' : ''}</button>`);
}

/** Liga os botões de tema existentes no documento (chamar após montar o layout). */
export function initThemeToggles(root = document) {
  root.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = '1';
    updateButton(btn);
    btn.addEventListener('click', () => setTheme(currentTheme() === 'light' ? 'dark' : 'light'));
  });
}
