/**
 * Autenticação (Supabase Auth) e controle de acesso no frontend.
 * O controle de acesso REAL é feito pelo banco (RLS); aqui apenas
 * direcionamos o usuário para a área correta.
 */
import { supabase, requireSupabase } from './supabase.js';

/** Caminho relativo à raiz do site (cada página define <body data-root>). */
export function url(path = '') {
  const root = document.body?.dataset.root || './';
  return root + path.replace(/^\//, '');
}
/** URL absoluta (usada nos links enviados por e-mail pelo Supabase Auth). */
export const absoluteUrl = (path) => new URL(url(path), location.href).href;

export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

let profileCache = null;
export async function getProfile(force = false) {
  if (!supabase) return null;
  if (profileCache && !force) return profileCache;
  const session = await getSession();
  if (!session) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (error) throw error;
  profileCache = data;
  return data;
}
export const clearProfileCache = () => { profileCache = null; };

export const isStaffRole = (role) => role === 'admin' || role === 'staff';
export const homeFor = (profile) => (profile && isStaffRole(profile.role) ? url('pages/admin.html') : url('pages/cliente.html'));

export async function signIn(email, password) {
  const sb = requireSupabase();
  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
  clearProfileCache();
  const profile = await getProfile(true);
  if (profile?.is_blocked) {
    await sb.auth.signOut();
    const err = new Error('Seu acesso está bloqueado. Entre em contato com a CaioSystem.');
    err.code = '42501';
    throw err;
  }
  return { session: data.session, profile };
}

export async function signUp({ email, password, full_name, phone, company }) {
  const sb = requireSupabase();
  const { data, error } = await sb.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      // Somente dados de perfil. O papel é sempre definido pelo banco como "client".
      data: { full_name, phone, company },
      emailRedirectTo: absoluteUrl('pages/login.html?confirmado=1')
    }
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  clearProfileCache();
  if (supabase) await supabase.auth.signOut();
  location.href = url('pages/login.html?saiu=1');
}

export async function sendPasswordReset(email) {
  const sb = requireSupabase();
  const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: absoluteUrl('pages/nova-senha.html')
  });
  if (error) throw error;
}

export async function updatePassword(password) {
  const sb = requireSupabase();
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
}

/**
 * Protege uma página. Redireciona para o login se não houver sessão e
 * para a área correta se o papel não for permitido.
 * @param {string[]} roles papéis permitidos
 * @returns {Promise<{session, profile}|null>}
 */
export async function guard(roles) {
  if (!supabase) return null;
  const session = await getSession();
  if (!session) {
    const next = encodeURIComponent(location.pathname.split('/').pop() + location.hash);
    location.replace(url(`pages/login.html?next=${next}`));
    return null;
  }
  const profile = await getProfile(true);
  if (!profile) {
    await supabase.auth.signOut();
    location.replace(url('pages/login.html'));
    return null;
  }
  if (profile.is_blocked) {
    await supabase.auth.signOut();
    location.replace(url('pages/login.html?bloqueado=1'));
    return null;
  }
  if (!roles.includes(profile.role)) {
    location.replace(homeFor(profile));
    return null;
  }
  // Sessão encerrada em outra aba → volta ao login.
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') location.replace(url('pages/login.html'));
  });
  return { session, profile };
}
