/**
 * Páginas de autenticação: login, cadastro, recuperação e nova senha.
 * Todas usam o Supabase Auth.
 */
import { initLayout } from '../core/layout.js';
import { html, mount, $, $$, qs } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading } from '../core/ui.js';
import { validate, validators as v, liveClear, passwordStrength } from '../core/validation.js';
import { maskPhone } from '../core/format.js';
import { supabase, friendlyError } from '../core/supabase.js';
import { signIn, signUp, sendPasswordReset, updatePassword, getSession, getProfile, homeFor, url } from '../core/auth.js';

initLayout();

const page = document.body.dataset.page;
const feedback = $('#auth-feedback');
const alert = (type, msg) => mount(feedback, html`<div class="form-alert ${type}" role="${type === 'error' ? 'alert' : 'status'}">${icon(type === 'success' ? 'check-circle' : type === 'error' ? 'alert-circle' : 'info')}<div>${msg}</div></div>`);

if (!supabase) alert('warning', 'A autenticação será ativada assim que a plataforma for conectada ao Supabase (js/config.js).');

/* Mostrar/ocultar senha */
$$('[data-toggle-password]').forEach((b) => b.addEventListener('click', () => {
  const input = b.parentElement.querySelector('input');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  b.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
  mount(b, icon(show ? 'eye-off' : 'eye'));
}));

/* Medidor de força */
$$('.password-meter').forEach((meter) => {
  const input = meter.parentElement.querySelector('input[type=password]');
  const bar = meter.querySelector('span');
  const colors = ['#ef4444', '#f97316', '#f59e0b', '#22c55e', '#16a34a'];
  input.addEventListener('input', () => {
    const s = passwordStrength(input.value);
    bar.style.width = `${input.value ? Math.max(15, s * 25) : 0}%`;
    bar.style.background = colors[s];
  });
});

/** Aceita apenas destinos internos (evita redirecionamento aberto). */
function safeNext() {
  const n = qs('next');
  return n && /^[a-z0-9-]+\.html(#[a-z0-9/_-]*)?$/i.test(n) ? url(`pages/${n}`) : null;
}

const confirmRule = (form) => (val) => val === form.password.value || 'As senhas não conferem.';

/* ---------------------------------------------------------------- */
if (page === 'login') {
  const form = $('#login-form');
  liveClear(form);
  if (qs('confirmado')) alert('success', 'E-mail confirmado! Agora você já pode entrar.');
  if (qs('saiu')) alert('info', 'Você saiu da sua conta.');
  if (qs('bloqueado')) alert('error', 'Seu acesso está bloqueado. Entre em contato com a CaioSystem.');
  if (qs('senha')) alert('success', 'Senha alterada com sucesso. Entre com a nova senha.');

  // Já logado → vai direto para a área correta.
  (async () => {
    if (!supabase || qs('saiu')) return;
    if (await getSession()) {
      const p = await getProfile().catch(() => null);
      if (p && !p.is_blocked) location.replace(safeNext() || homeFor(p));
    }
  })();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(form, { email: [v.required, v.email], password: [v.required] })) return;
    const btn = form.querySelector('[type=submit]');
    setLoading(btn, true);
    mount(feedback, '');
    try {
      const { profile } = await signIn(form.email.value, form.password.value);
      toast.success('Login realizado.');
      location.replace(safeNext() || homeFor(profile));
    } catch (err) {
      alert('error', friendlyError(err));
      form.password.value = '';
      form.password.focus();
    } finally {
      setLoading(btn, false);
    }
  });
}

/* ---------------------------------------------------------------- */
if (page === 'cadastro') {
  const form = $('#signup-form');
  liveClear(form);
  form.phone.addEventListener('input', (e) => { e.target.value = maskPhone(e.target.value); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = validate(form, {
      full_name: [v.required, v.min(3), v.fullName],
      phone: [v.phone],
      email: [v.required, v.email],
      password: [v.required, v.password],
      password2: [v.required, confirmRule(form)],
      consent: [v.checked]
    });
    if (!ok) return;
    const btn = form.querySelector('[type=submit]');
    setLoading(btn, true);
    mount(feedback, '');
    try {
      const data = await signUp({
        email: form.email.value,
        password: form.password.value,
        full_name: form.full_name.value.trim(),
        phone: form.phone.value.trim(),
        company: form.company.value.trim()
      });
      // Com confirmação de e-mail ativa (recomendado), não há sessão até confirmar.
      if (data.session) {
        location.replace(url('pages/cliente.html'));
        return;
      }
      form.hidden = true;
      alert('success', html`<strong>Conta criada!</strong><br>Enviamos um link de confirmação para <strong>${form.email.value.trim()}</strong>. Confirme o e-mail para acessar a área do cliente. Se não encontrar, verifique a caixa de spam.`);
    } catch (err) {
      alert('error', friendlyError(err));
    } finally {
      setLoading(btn, false);
    }
  });
}

/* ---------------------------------------------------------------- */
if (page === 'recuperar') {
  const form = $('#recover-form');
  liveClear(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(form, { email: [v.required, v.email] })) return;
    const btn = form.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      await sendPasswordReset(form.email.value);
      // Mensagem neutra: não revela se o e-mail está cadastrado.
      alert('success', 'Se houver uma conta com este e-mail, você receberá um link para redefinir a senha em alguns minutos.');
      form.hidden = true;
    } catch (err) {
      alert('error', friendlyError(err));
    } finally {
      setLoading(btn, false);
    }
  });
}

/* ---------------------------------------------------------------- */
if (page === 'nova-senha') {
  const form = $('#reset-form');
  const intro = $('#reset-intro');
  liveClear(form);
  const enable = () => {
    form.hidden = false;
    intro.textContent = 'Crie uma nova senha para a sua conta.';
  };
  if (supabase) {
    // O Supabase processa o token do link e dispara PASSWORD_RECOVERY.
    supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') enable(); });
    const hashError = new URLSearchParams(location.hash.slice(1)).get('error_description');
    setTimeout(async () => {
      if (!form.hidden) return;
      if (await getSession()) enable();
      else {
        intro.textContent = '';
        alert('error', hashError ? `Link inválido ou expirado (${hashError}). Solicite um novo link.` : 'Link inválido ou expirado. Solicite um novo link de recuperação.');
      }
    }, 1200);
  } else {
    intro.textContent = '';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(form, { password: [v.required, v.password], password2: [v.required, confirmRule(form)] })) return;
    const btn = form.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      await updatePassword(form.password.value);
      await supabase.auth.signOut();
      location.replace(url('pages/login.html?senha=1'));
    } catch (err) {
      alert('error', friendlyError(err));
    } finally {
      setLoading(btn, false);
    }
  });
}
