/** Helpers de acesso a dados usados pelos painéis. */
import { requireSupabase } from './supabase.js';

/** Executa uma consulta do Supabase e lança o erro, se houver. */
export async function q(builder) {
  const { data, error, count } = await builder;
  if (error) throw error;
  return count !== undefined && count !== null && data === null ? count : data;
}

/** Consulta com contagem total (para paginação). */
export async function qCount(builder) {
  const { data, error, count } = await builder;
  if (error) throw error;
  return { data, count: count ?? 0 };
}

export async function rpc(name, params) {
  const sb = requireSupabase();
  const { data, error } = await sb.rpc(name, params);
  if (error) throw error;
  return data;
}

export const db = (table) => requireSupabase().from(table);

/** Remove chaves com string vazia → null (para colunas opcionais). */
export function nullify(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k] = v === '' ? null : v;
  return out;
}

/** Converte texto com uma opção por linha em array. */
export const linesToArray = (text) => String(text || '').split('\n').map((s) => s.trim()).filter(Boolean);
export const arrayToLines = (arr) => (arr || []).join('\n');
