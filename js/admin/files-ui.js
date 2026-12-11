/** Componentes de arquivos do painel admin (bucket privado "project-files"). */
import { html, $ } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, openModal, confirmDialog } from '../core/ui.js';
import { dateTime, fileSize } from '../core/format.js';
import { friendlyError } from '../core/supabase.js';
import { uploadFile, removeFile, openPrivateFile, checkFile, DOC_ACCEPT } from '../core/files.js';
import { q, db } from '../core/data.js';
import { CONFIG } from '../config.js';
import { ctx } from './context.js';

/** Lista de anexos com ações (abrir, visibilidade, excluir). */
export function filesList(files) {
  if (!files.length) return html`<div class="panel-body muted">Nenhum arquivo.</div>`;
  return html`<div class="list">${files.map((f) => html`<div class="list-item">
    ${icon('file')}
    <div class="grow"><div class="title">${f.file_name}</div>
      <div class="sub">${f.projects?.name ? `${f.projects.name} · ` : ''}${f.bucket === 'lead-attachments' ? 'Anexo da solicitação · ' : ''}${fileSize(f.size_bytes)} · ${dateTime(f.created_at)}</div></div>
    ${f.bucket === 'project-files' ? (f.visible_to_client
      ? html`<button class="btn btn-ghost btn-xs" data-visibility="${f.id}" data-value="false" title="Ocultar do cliente">${icon('eye')}</button>`
      : html`<button class="btn btn-ghost btn-xs" data-visibility="${f.id}" data-value="true" title="Tornar visível ao cliente">${icon('eye-off')}</button>`) : ''}
    <button class="btn btn-ghost btn-xs" data-open="${f.path}" data-bucket="${f.bucket}" title="Abrir">${icon('download')}</button>
    <button class="btn btn-ghost btn-xs" data-remove-file="${f.id}" data-path="${f.path}" data-bucket="${f.bucket}" title="Excluir">${icon('trash')}</button>
  </div>`)}</div>`;
}

export function bindFileActions(root, onChange) {
  root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', async () => {
    try { await openPrivateFile(b.dataset.bucket, b.dataset.open); } catch (err) { toast.error(friendlyError(err)); }
  }));
  root.querySelectorAll('[data-visibility]').forEach((b) => b.addEventListener('click', async () => {
    try {
      await q(db('attachments').update({ visible_to_client: b.dataset.value === 'true' }).eq('id', b.dataset.visibility));
      toast.success(b.dataset.value === 'true' ? 'Arquivo visível para o cliente.' : 'Arquivo ocultado do cliente.');
      onChange?.();
    } catch (err) { toast.error(friendlyError(err)); }
  }));
  root.querySelectorAll('[data-remove-file]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Excluir arquivo', message: 'O arquivo será removido do armazenamento. Esta ação não pode ser desfeita.', confirmText: 'Excluir', danger: true });
    if (!ok) return;
    try {
      await removeFile(b.dataset.bucket, b.dataset.path);
      await q(db('attachments').delete().eq('id', b.dataset.removeFile));
      toast.success('Arquivo excluído.');
      onChange?.();
    } catch (err) { toast.error(friendlyError(err)); }
  }));
}

/** Modal de envio de arquivo para um cliente/projeto. */
export function uploadClientFileModal({ clientId, projectId = null, projects = [], onDone }) {
  const maxMB = CONFIG.uploads.projectMaxMB;
  const m = openModal({
    title: 'Enviar arquivo',
    body: html`<form class="form" id="admin-upload-form" novalidate>
      <div class="field"><label for="au-file">Arquivos (até ${maxMB} MB cada)</label><input class="input" type="file" id="au-file" name="file" multiple accept="${DOC_ACCEPT}"><span class="field-error"></span></div>
      ${projectId ? '' : html`<div class="field"><label for="au-project">Projeto</label><select class="select" id="au-project" name="project_id"><option value="">Geral (sem projeto)</option>${projects.map((p) => html`<option value="${p.id}">${p.name}</option>`)}</select></div>`}
      <label class="checkbox"><input type="checkbox" name="visible" checked> <span>Visível para o cliente na área do cliente</span></label>
    </form>`,
    footer: html`<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="au-send">${icon('upload')} Enviar</button>`
  });
  const form = $('#admin-upload-form', m.el);
  $('#au-send', m.el).addEventListener('click', async (e) => {
    const list = [...form.file.files];
    const field = form.file.closest('.field');
    const err = !list.length ? 'Selecione ao menos um arquivo.' : list.map((f) => checkFile(f, { maxMB })).find(Boolean);
    if (err) { field.classList.add('has-error'); field.querySelector('.field-error').textContent = err; return; }
    const btn = e.currentTarget;
    setLoading(btn, true);
    const pid = projectId || form.project_id?.value || null;
    try {
      for (const f of list) {
        const path = await uploadFile('project-files', `${clientId}/${pid || 'geral'}`, f);
        await q(db('attachments').insert({
          bucket: 'project-files', path, file_name: f.name, mime_type: f.type, size_bytes: f.size,
          client_id: clientId, project_id: pid, visible_to_client: form.visible.checked, uploaded_by: ctx.profile.id
        }));
      }
      toast.success(list.length > 1 ? `${list.length} arquivos enviados.` : 'Arquivo enviado.');
      m.close();
      onDone?.();
    } catch (error) { toast.error(friendlyError(error)); setLoading(btn, false); }
  });
}
