/**
 * Cliente Supabase compartilhado por todas as páginas.
 * A biblioteca oficial é carregada como módulo ES a partir do jsDelivr.
 */
import { CONFIG, isSupabaseConfigured } from '../config.js';

/** Versão da biblioteca. Fixe uma versão exata (ex.: '2.49.4') em produção, se preferir. */
const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

let client = null;
let loadError = null;
if (isSupabaseConfigured) {
  try {
    // Import dinâmico: se a CDN falhar, as páginas públicas continuam funcionando.
    const { createClient } = await import(SUPABASE_JS);
    client = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  } catch (err) {
    loadError = err;
    console.error('[CaioSystem] Falha ao carregar a biblioteca do Supabase:', err);
  }
}

export const supabase = client;
export const supabaseLoadError = loadError;

export { isSupabaseConfigured };

/** Erro padronizado quando o backend ainda não foi configurado. */
export class NotConfiguredError extends Error {
  constructor() {
    super(supabaseLoadError
      ? 'Não foi possível carregar os serviços da plataforma. Verifique sua conexão e recarregue a página.'
      : 'A plataforma ainda não foi conectada ao Supabase. Configure js/config.js (veja o README).');
    this.name = 'NotConfiguredError';
  }
}

/** Garante que o Supabase está configurado antes de usar. */
export function requireSupabase() {
  if (!supabase) throw new NotConfiguredError();
  return supabase;
}

/**
 * Converte erros do Supabase/PostgREST em mensagens amigáveis em português.
 * Mensagens geradas pelas nossas funções SQL (RAISE EXCEPTION) já vêm em PT-BR.
 */
export function friendlyError(error) {
  if (!error) return 'Ocorreu um erro inesperado.';
  if (error instanceof NotConfiguredError) return error.message;
  const msg = String(error.message || error.error_description || error || '');
  const code = error.code || '';

  const map = [
    [/Invalid login credentials/i, 'E-mail ou senha incorretos.'],
    [/Email not confirmed/i, 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.'],
    [/User already registered/i, 'Já existe uma conta com este e-mail. Tente entrar ou recuperar a senha.'],
    [/Password should be at least/i, 'A senha não atende aos requisitos mínimos de segurança.'],
    [/weak.?password/i, 'Senha muito fraca. Use letras, números e símbolos.'],
    [/rate limit|too many requests/i, 'Muitas tentativas em pouco tempo. Aguarde alguns minutos.'],
    [/User is banned|banned/i, 'Seu acesso está bloqueado. Entre em contato com a CaioSystem.'],
    [/Failed to fetch|NetworkError|Load failed/i, 'Não foi possível conectar ao servidor. Verifique sua internet.'],
    [/JWT expired/i, 'Sua sessão expirou. Entre novamente.'],
    [/payload too large|exceeded the maximum allowed size/i, 'Arquivo maior que o permitido.'],
    [/mime type .* is not supported|invalid mime/i, 'Tipo de arquivo não permitido.'],
    [/duplicate key value.*email/i, 'Já existe um cadastro com este e-mail.'],
    [/duplicate key value.*slug/i, 'Já existe um registro com este identificador (slug).'],
    [/duplicate key/i, 'Registro duplicado.'],
    [/violates foreign key/i, 'Este registro está vinculado a outros dados e não pode ser removido.'],
    [/row-level security|permission denied|not allowed/i, 'Você não tem permissão para realizar esta ação.'],
    [/violates check constraint/i, 'Algum campo está fora do formato permitido.']
  ];
  for (const [re, text] of map) if (re.test(msg)) return text;

  // Mensagens de validação vindas das funções SQL (códigos 22023, 42501, 54000).
  if (['22023', '42501', '54000', 'P0001'].includes(code) && msg) return msg;
  if (/[áéíóúãõç]/i.test(msg) && msg.length < 200) return msg;
  return 'Não foi possível concluir a operação. Tente novamente.';
}

/**
 * Traduz o erro de uma chamada a Edge Function.
 * Retorna { notDeployed, message } — notDeployed indica função ausente/inacessível.
 */
export async function functionError(err) {
  if (err?.name === 'FunctionsHttpError' && err.context && typeof err.context.json === 'function') {
    const status = err.context.status;
    let body = null;
    try { body = await err.context.json(); } catch { /* corpo não-JSON */ }
    if (status === 404 && !body?.error) return { notDeployed: true, message: '' };
    return { notDeployed: false, message: body?.error || friendlyError(err) };
  }
  if (/FunctionsFetchError|FunctionsRelayError|Failed to send a request/i.test(`${err?.name} ${err?.message}`)) {
    return { notDeployed: true, message: '' };
  }
  return { notDeployed: false, message: friendlyError(err) };
}
