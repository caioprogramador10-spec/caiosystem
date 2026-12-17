/** Gestão do catálogo de serviços exibido no site. */
import { html, mount, $ } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, skeletonLines, emptyState, openModal, confirmDialog } from '../core/ui.js';
import { slugify } from '../core/format.js';
import { validate, validators as v, liveClear } from '../core/validation.js';
import { friendlyError } from '../core/supabase.js';
import { q, db, linesToArray, arrayToLines } from '../core/data.js';
import { ctx, pageHead, readForm } from './context.js';

const ICONS = ['code', 'layers', 'globe', 'smartphone', 'zap', 'cpu', 'plug', 'cloud', 'lightbulb', 'wrench', 'chart', 'shield', 'rocket', 'settings', 'users', 'briefcase', 'compass', 'activity'];

export async function viewServices(view, _p, stale) {
  mount(view, skeletonLines(8));
  const rows = await q(db('services').select('*').order('sort_order').order('title'));
  if (stale()) return;
  mount(view, html`
    ${pageHead('Serviços', 'Serviços exibidos no site e no formulário de orçamento. Apenas serviços ativos aparecem publicamente.', html`<button class="btn btn-primary btn-sm" id="btn-new-service">${icon('plus')} Novo serviço</button>`)}
    <div class="panel">${rows.length ? html`<div class="table-wrap"><table class="table">
      <thead><tr><th>Ordem</th><th>Serviço</th><th>Categoria</th><th>Status</th><th class="text-right">Ações</th></tr></thead>
      <tbody>${rows.map((s) => html`<tr>
        <td>${s.sort_order}</td>
        <td><div class="flex items-center">${icon(s.icon)}<div><strong>${s.title}</strong><div class="cell-sub">/${s.slug}</div></div></div></td>
        <td>${s.category}</td>
        <td><label class="switch"><input type="checkbox" data-toggle="${s.id}" ${s.is_active ? 'checked' : ''} aria-label="Serviço ativo"> <span>${s.is_active ? 'Ativo' : 'Inativo'}</span></label></td>
        <td class="text-right"><button class="btn btn-ghost btn-xs" data-edit="${s.id}">${icon('edit')} Editar</button>
          ${ctx.isAdmin ? html`<button class="btn btn-ghost btn-xs" data-del="${s.id}" aria-label="Excluir serviço">${icon('trash')}</button>` : ''}</td>
      </tr>`)}</tbody></table></div>`
      : html`<div class="panel-body">${emptyState({ iconName: 'layers', title: 'Nenhum serviço cadastrado', text: 'Execute o arquivo database/seed.sql ou cadastre o primeiro serviço.' })}</div>`}</div>`);

  const reload = () => ctx.router.render();
  $('#btn-new-service').addEventListener('click', () => serviceModal(null, rows.length + 1, reload));
  view.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => serviceModal(rows.find((s) => s.id === b.dataset.edit), 0, reload)));
  view.querySelectorAll('[data-toggle]').forEach((cb) => cb.addEventListener('change', async () => {
    try {
      await q(db('services').update({ is_active: cb.checked }).eq('id', cb.dataset.toggle));
      cb.nextElementSibling.textContent = cb.checked ? 'Ativo' : 'Inativo';
      toast.success(cb.checked ? 'Serviço ativado.' : 'Serviço desativado.');
    } catch (err) { cb.checked = !cb.checked; toast.error(friendlyError(err)); }
  }));
  view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    const s = rows.find((x) => x.id === b.dataset.del);
    if (!(await confirmDialog({ title: 'Excluir serviço', message: `Excluir "${s.title}"? Solicitações antigas mantêm o nome do serviço. Prefira desativar se quiser apenas ocultar.`, confirmText: 'Excluir', danger: true }))) return;
    try { await q(db('services').delete().eq('id', s.id)); toast.success('Serviço excluído.'); reload(); } catch (err) { toast.error(friendlyError(err)); }
  }));
}

function serviceModal(service, nextOrder, onSaved) {
  const s = service || { icon: 'code', is_active: true, sort_order: nextOrder };
  const m = openModal({
    title: service ? 'Editar serviço' : 'Novo serviço',
    size: 'lg',
    body: html`<form class="form" id="service-form" novalidate>
      <div class="form-row">
        <div class="field"><label for="sv-title">Título <span class="req">*</span></label><input class="input" id="sv-title" name="title" maxlength="120" value="${s.title || ''}"><span class="field-error"></span></div>
        <div class="field"><label for="sv-slug">Slug (URL) <span class="req">*</span></label><input class="input" id="sv-slug" name="slug" maxlength="80" value="${s.slug || ''}" placeholder="ex.: sistemas-web"><span class="field-error"></span></div>
      </div>
      <div class="form-row form-row-3">
        <div class="field"><label for="sv-cat">Categoria <span class="req">*</span></label><input class="input" id="sv-cat" name="category" maxlength="60" value="${s.category || ''}"><span class="field-error"></span></div>
        <div class="field"><label for="sv-icon">Ícone</label><select class="select" id="sv-icon" name="icon">${ICONS.map((i) => html`<option value="${i}" ${s.icon === i ? 'selected' : ''}>${i}</option>`)}</select></div>
        <div class="field"><label for="sv-order">Ordem</label><input class="input" type="number" min="0" id="sv-order" name="sort_order" value="${s.sort_order ?? 0}"></div>
      </div>
      <div class="field"><label for="sv-short">Resumo (cards) <span class="req">*</span></label><textarea class="textarea" id="sv-short" name="short_description" maxlength="300" rows="2">${s.short_description || ''}</textarea><span class="field-error"></span></div>
      <div class="field"><label for="sv-desc">Descrição completa <span class="req">*</span></label><textarea class="textarea" id="sv-desc" name="description" maxlength="5000" rows="4">${s.description || ''}</textarea><span class="field-error"></span></div>
      <div class="form-row">
        <div class="field"><label for="sv-problems">Problemas que resolve <span class="hint">(um por linha)</span></label><textarea class="textarea" id="sv-problems" name="problems" rows="4">${arrayToLines(s.problems)}</textarea></div>
        <div class="field"><label for="sv-benefits">Benefícios <span class="hint">(um por linha)</span></label><textarea class="textarea" id="sv-benefits" name="benefits" rows="4">${arrayToLines(s.benefits)}</textarea></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="sv-aud">Público indicado</label><textarea class="textarea" id="sv-aud" name="audience" maxlength="1000" rows="3">${s.audience || ''}</textarea></div>
        <div class="field"><label for="sv-tech">Tecnologias <span class="hint">(uma por linha)</span></label><textarea class="textarea" id="sv-tech" name="technologies" rows="3">${arrayToLines(s.technologies)}</textarea></div>
      </div>
      <label class="checkbox"><input type="checkbox" name="is_active" ${s.is_active ? 'checked' : ''}> <span>Serviço ativo (visível no site)</span></label>
    </form>`,
    footer: html`<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="sv-save">Salvar</button>`
  });
  const form = $('#service-form', m.el);
  liveClear(form);
  if (!service) form.title.addEventListener('input', () => { if (!form.slug.dataset.touched) form.slug.value = slugify(form.title.value); });
  form.slug.addEventListener('input', () => { form.slug.dataset.touched = '1'; });

  $('#sv-save', m.el).addEventListener('click', async (e) => {
    const ok = validate(form, {
      title: [v.required, v.min(3)],
      slug: [v.required, (val) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(val) || 'Use apenas letras minúsculas, números e hífens.'],
      category: [v.required, v.min(2)],
      short_description: [v.required, v.min(10)],
      description: [v.required, v.min(10)]
    });
    if (!ok) return;
    const btn = e.currentTarget;
    setLoading(btn, true);
    try {
      const data = readForm(form);
      data.problems = linesToArray(form.problems.value);
      data.benefits = linesToArray(form.benefits.value);
      data.technologies = linesToArray(form.technologies.value);
      data.audience = data.audience || '';
      data.sort_order = Number(data.sort_order) || 0;
      if (service) await q(db('services').update(data).eq('id', service.id));
      else await q(db('services').insert(data));
      toast.success('Serviço salvo.');
      m.close();
      onSaved();
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });
}
