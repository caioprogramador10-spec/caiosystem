/**
 * Upload e download de arquivos no Supabase Storage.
 * As regras de quem pode enviar/ler estão nas políticas de storage.objects
 * (database/schema.sql). Aqui validamos tipo/tamanho para dar feedback rápido.
 */
import { requireSupabase } from './supabase.js';

export const ALLOWED_DOC_TYPES = [
  'application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip', 'application/x-zip-compressed'
];
export const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
export const DOC_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip';

/** Nome de arquivo seguro para o caminho no storage. */
export function safeFileName(name) {
  const clean = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+/, '').slice(-90);
  return clean || 'arquivo';
}

export function checkFile(file, { types = ALLOWED_DOC_TYPES, maxMB = 10 } = {}) {
  if (!types.includes(file.type)) return `“${file.name}”: tipo de arquivo não permitido.`;
  if (file.size > maxMB * 1024 * 1024) return `“${file.name}”: excede o limite de ${maxMB} MB.`;
  if (file.size === 0) return `“${file.name}”: arquivo vazio.`;
  return '';
}

const rand = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)).slice(0, 8);

export async function uploadFile(bucket, folder, file) {
  const sb = requireSupabase();
  const path = `${folder.replace(/\/$/, '')}/${Date.now()}-${rand()}-${safeFileName(file.name)}`;
  const { error } = await sb.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false, cacheControl: '3600' });
  if (error) throw error;
  return path;
}

export async function signedUrl(bucket, path, seconds = 300, download = false) {
  const sb = requireSupabase();
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, seconds, download ? { download: true } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

export function publicUrl(bucket, path) {
  const sb = requireSupabase();
  return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export async function removeFile(bucket, path) {
  const sb = requireSupabase();
  const { error } = await sb.storage.from(bucket).remove([path]);
  if (error) throw error;
}

/** Abre um arquivo privado em nova aba usando URL assinada temporária. */
export async function openPrivateFile(bucket, path) {
  // Abre a aba antes do await para não ser bloqueada como pop-up.
  const win = window.open('', '_blank');
  if (win) win.opener = null;
  try {
    const link = await signedUrl(bucket, path, 120);
    if (win) win.location.href = link; else location.assign(link);
  } catch (err) {
    win?.close();
    throw err;
  }
}
