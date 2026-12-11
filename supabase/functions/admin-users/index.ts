/**
 * admin-users — operações de Auth que exigem a chave service_role.
 * Chamada pelo painel admin com o JWT do usuário logado; a função confirma no banco
 * que quem chama é administrador ativo antes de executar qualquer ação.
 *
 * Ações (POST JSON):
 *   { action: 'invite', email, full_name?, redirect_to? }  → convite por e-mail (Supabase Auth)
 *   { action: 'ban',    user_id }                          → bloqueia login e invalida renovação de sessão
 *   { action: 'unban',  user_id }                          → remove o bloqueio
 *
 * Segredos opcionais: SITE_URL (restringe redirect_to ao domínio do site), ALLOWED_ORIGIN (CORS).
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SITE = (Deno.env.get('SITE_URL') ?? '').replace(/\/$/, '');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  // 1) Identifica quem chama a partir do JWT enviado pelo navegador.
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return json({ error: 'Não autenticado.' }, 401);
  const asUser = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: userError } = await asUser.auth.getUser();
  if (userError || !user) return json({ error: 'Sessão inválida.' }, 401);

  // 2) Confirma no banco que é administrador e não está bloqueado.
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: me } = await admin.from('profiles').select('role, is_blocked').eq('id', user.id).maybeSingle();
  if (!me || me.role !== 'admin' || me.is_blocked) return json({ error: 'Apenas administradores podem executar esta ação.' }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Requisição inválida.' }, 400); }
  const action = String(body.action ?? '');

  const log = (act: string, entityId: string | null, details: Record<string, unknown>) =>
    admin.from('activity_logs').insert({ actor_id: user.id, action: act, entity_type: 'auth', entity_id: entityId, details });

  try {
    if (action === 'invite') {
      const email = String(body.email ?? '').trim().toLowerCase();
      if (!EMAIL.test(email) || email.length > 254) return json({ error: 'E-mail inválido.' }, 400);
      let redirectTo = typeof body.redirect_to === 'string' ? body.redirect_to : undefined;
      if (redirectTo && SITE && !redirectTo.startsWith(SITE + '/')) redirectTo = `${SITE}/pages/nova-senha.html`;
      const fullName = String(body.full_name ?? '').slice(0, 120);
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: fullName }, redirectTo });
      if (error) {
        const msg = /already|registered|exists/i.test(error.message)
          ? 'Este e-mail já possui conta. O cliente pode entrar ou usar "Esqueci minha senha".'
          : error.message;
        return json({ error: msg }, 400);
      }
      await log('invite', data.user?.id ?? null, { email });
      return json({ ok: true });
    }

    if (action === 'ban' || action === 'unban') {
      const userId = String(body.user_id ?? '');
      if (!UUID.test(userId)) return json({ error: 'Usuário inválido.' }, 400);
      if (userId === user.id) return json({ error: 'Você não pode bloquear a si mesmo.' }, 400);
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: action === 'ban' ? '876000h' : 'none' });
      if (error) return json({ error: error.message }, 400);
      await log(action, userId, {});
      return json({ ok: true });
    }

    return json({ error: 'Ação desconhecida.' }, 400);
  } catch (err) {
    console.error('admin-users:', err);
    return json({ error: 'Erro interno ao executar a ação.' }, 500);
  }
});
