/**
 * Validação de formulários no navegador.
 * IMPORTANTE: é apenas uma camada de experiência do usuário. A validação
 * definitiva acontece no banco (constraints + funções SQL + RLS).
 */
export const validators = {
  required: (v) => String(v ?? '').trim().length > 0 || 'Campo obrigatório.',
  email: (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim()) || 'Informe um e-mail válido.',
  phone: (v) => !v || String(v).replace(/\D/g, '').length >= 10 || 'Informe um telefone válido com DDD.',
  min: (n) => (v) => !v || String(v).trim().length >= n || `Mínimo de ${n} caracteres.`,
  max: (n) => (v) => !v || String(v).trim().length <= n || `Máximo de ${n} caracteres.`,
  fullName: (v) => !v || /\S+\s+\S+/.test(String(v).trim()) || 'Informe nome e sobrenome.',
  password: (v) => {
    const s = String(v || '');
    if (s.length < 8) return 'A senha deve ter pelo menos 8 caracteres.';
    if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return 'Use letras e números na senha.';
    return true;
  },
  url: (v) => !v || /^https?:\/\/[^\s]+\.[^\s]+/i.test(String(v).trim()) || 'Informe uma URL válida (https://...).',
  checked: (v) => v === true || v === 'on' || 'É necessário marcar esta opção.'
};

/** Mostra/limpa a mensagem de erro de um campo. */
export function setFieldError(input, message) {
  const field = input.closest('.field') || input.parentElement;
  if (!field) return;
  let err = field.querySelector('.field-error');
  if (!err) {
    err = document.createElement('span');
    err.className = 'field-error';
    field.appendChild(err);
  }
  if (!err.id) err.id = `${input.id || input.name}-error`;
  if (message) {
    field.classList.add('has-error');
    err.textContent = message;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', err.id);
  } else {
    field.classList.remove('has-error');
    err.textContent = '';
    input.removeAttribute('aria-invalid');
  }
}

/**
 * Valida campos de um formulário.
 * @param {HTMLFormElement|HTMLElement} root
 * @param {Record<string, Function[]>} rules  nome do campo → lista de validadores
 * @returns {boolean} true se válido. Foca o primeiro campo inválido.
 */
export function validate(root, rules) {
  let firstInvalid = null;
  for (const [name, fns] of Object.entries(rules)) {
    const input = root.querySelector(`[name="${name}"]`);
    if (!input) continue;
    const value = input.type === 'checkbox' ? input.checked
      : input.type === 'radio' ? (root.querySelector(`[name="${name}"]:checked`)?.value || '')
      : input.value;
    let message = '';
    for (const fn of fns) {
      const r = fn(value, root);
      if (r !== true) { message = r; break; }
    }
    setFieldError(input, message);
    if (message && !firstInvalid) firstInvalid = input;
  }
  if (firstInvalid) firstInvalid.focus({ preventScroll: false });
  return !firstInvalid;
}

/** Limpa o erro de um campo assim que o usuário corrige. */
export function liveClear(root) {
  root.addEventListener('input', (e) => {
    if (e.target.matches('.input, .select, .textarea, input[type=checkbox], input[type=radio]')) setFieldError(e.target, '');
  });
  root.addEventListener('change', (e) => {
    if (e.target.matches('input[type=checkbox], input[type=radio], .select')) setFieldError(e.target, '');
  });
}

/** Força da senha 0..4 */
export function passwordStrength(pw = '') {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}
