/** Gestão do portfólio (com imagens no bucket público) e dos depoimentos. */
import { html, mount, $ } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, skeletonCards, skeletonLines, emptyState, openModal, confirmDialog } from '../core/ui.js';
import { date, slugify } from '../core/format.js';
import { validate, validators as v, liveClear } from '../core/validation.js';
import { friendlyError } from '../core/supabase.js';
import { q, db, linesToArray, arrayToLines } from '../core/data.js';
import { checkFile, uploadFile, publicUrl, removeFile, ALLOWED_IMAGE_TYPES } from '../core/files.js';
import { ctx, pageHead, readForm, clientOptions } from './context.js';

const IMAGE_ACCEPT = ALLOWED_IMAGE_TYPES.join(',');
const IMAGE_MAX_MB = 5; // limite do bucket public-assets

async function uploadImage(file, folder) {
  const problem = checkFile(file, { types: ALLOWED_IMAGE_TYPES, maxMB: IMAGE_MAX_MB });
  if (problem) throw new Error(problem);
  const path = await uploadFile('public-assets', folder, file);
  return { path, url: publicUrl('public-assets', path) };
}
const tryRemove = (path) => (path ? removeFile('public-assets', path).catch(() => null) : null);

/* ================================================================== */
/* PORTFÓLIO                                                           */
/* ================================================================== */
export async function viewPortfolio(view, id, stale) {
  if (id) return viewItem(view, id, stale);
  mount(view, html`<div class="entity-grid">${skeletonCards(3)}</div>`);
  const rows = await q(db('portfolio').select('id, slug, title, category, cover_url, is_published, is_featured, result_verified, sort_order, published_at').order('sort_order').order('created_at', { ascending: false }));
  if (stale()) return;
  mount(view, html`
    ${pageHead('Portfólio', 'Somente projetos publicados aparecem no site. Resultados só são exibidos quando marcados como comprovados.', html`<button class="btn btn-primary btn-sm" id="btn-new-pf">${icon('plus')} Novo projeto</button>`)}
    ${rows.length ? html`<div class="entity-grid">${rows.map((p) => html`
      <a class="entity-card" href="#portfolio/${p.id}">
        ${p.cover_url ? html`<img src="${p.cover_url}" alt="" loading="lazy" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px">` : ''}
        <div class="top"><div><h3>${p.title}</h3><div class="cell-sub">${p.category}</div></div>
          ${p.is_published ? html`<span class="badge badge-green">Publicado</span>` : html`<span class="badge badge-gray">Rascunho</span>`}</div>
        <div class="meta">${p.is_featured ? html`<span>${icon('star')} Destaque</span>` : ''}${p.result_verified ? html`<span>${icon('check-circle')} Resultado comprovado</span>` : ''}${p.published_at ? html`<span>${icon('calendar')} ${date(p.published_at)}</span>` : ''}</div>
      </a>`)}</div>`
      : emptyState({ iconName: 'image', title: 'Portfólio vazio', text: 'Cadastre projetos reais entregues. A seção de portfólio do site fica oculta até haver itens publicados.' })}`);
  $('#btn-new-pf').addEventListener('click', () => portfolioModal(null, (p) => { location.hash = `#portfolio/${p.id}`; }));
}

function portfolioModal(item, onSaved) {
  const p = item || { sort_order: 0 };
  const m = openModal({
    title: item ? 'Editar projeto do portfólio' : 'Novo projeto do portfólio',
    size: 'lg',
    body: html`<form class="form" id="pf-form" novalidate>
      <div class="form-row">
        <div class="field"><label for="pf-title">Título <span class="req">*</span></label><input class="input" id="pf-title" name="title" maxlength="160" value="${p.title || ''}"><span class="field-error"></span></div>
        <div class="field"><label for="pf-slug">Slug <span class="req">*</span></label><input class="input" id="pf-slug" name="slug" maxlength="80" value="${p.slug || ''}"><span class="field-error"></span></div>
      </div>
      <div class="form-row form-row-3">
        <div class="field"><label for="pf-cat">Categoria <span class="req">*</span></label><input class="input" id="pf-cat" name="category" maxlength="60" value="${p.category || ''}" placeholder="Ex.: Sistema web"><span class="field-error"></span></div>
        <div class="field"><label for="pf-client">Cliente (nome exibido)</label><input class="input" id="pf-client" name="client_name" maxlength="120" value="${p.client_name || ''}" placeholder="Somente com autorização"></div>
        <div class="field"><label for="pf-order">Ordem</label><input class="input" type="number" min="0" id="pf-order" name="sort_order" value="${p.sort_order ?? 0}"></div>
      </div>
      <div class="field"><label for="pf-summary">Resumo <span class="req">*</span></label><textarea class="textarea" id="pf-summary" name="summary" maxlength="400" rows="2">${p.summary || ''}</textarea><span class="field-error"></span></div>
      <div class="field"><label for="pf-desc">Descrição</label><textarea class="textarea" id="pf-desc" name="description" maxlength="8000" rows="4">${p.description || ''}</textarea></div>
      <div class="form-row">
        <div class="field"><label for="pf-problem">Problema do cliente</label><textarea class="textarea" id="pf-problem" name="problem" maxlength="3000" rows="3">${p.problem || ''}</textarea></div>
        <div class="field"><label for="pf-solution">Solução desenvolvida</label><textarea class="textarea" id="pf-solution" name="solution" maxlength="3000" rows="3">${p.solution || ''}</textarea></div>
      </div>
      <div class="field"><label for="pf-result">Resultado obtido</label><textarea class="textarea" id="pf-result" name="result" maxlength="3000" rows="3">${p.result || ''}</textarea>
        <label class="checkbox mt-1"><input type="checkbox" name="result_verified" ${p.result_verified ? 'checked' : ''}> <span>Resultado comprovado (só assim ele aparece no site)</span></label></div>
      <div class="form-row">
        <div class="field"><label for="pf-tech">Tecnologias <span class="hint">(uma por linha)</span></label><textarea class="textarea" id="pf-tech" name="technologies" rows="3">${arrayToLines(p.technologies)}</textarea></div>
        <div class="field"><label for="pf-url">Link do projeto</label><input class="input" id="pf-url" name="project_url" maxlength="300" value="${p.project_url || ''}" placeholder="https://"><span class="field-error"></span></div>
      </div>
      <div class="flex flex-wrap">
        <label class="checkbox"><input type="checkbox" name="is_published" ${p.is_published ? 'checked' : ''}> <span>Publicado no site</span></label>
        <label class="checkbox"><input type="checkbox" name="is_featured" ${p.is_featured ? 'checked' : ''}> <span>Destaque na página inicial</span></label>
      </div>
    </form>`,
    footer: html`<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="pf-save">Salvar</button>`
  });
  const form = $('#pf-form', m.el);
  liveClear(form);
  if (!item) form.title.addEventListener('input', () => { if (!form.slug.dataset.touched) form.slug.value = slugify(form.title.value); });
  form.slug.addEventListener('input', () => { form.slug.dataset.touched = '1'; });

  $('#pf-save', m.el).addEventListener('click', async (e) => {
    const ok = validate(form, {
      title: [v.required, v.min(3)],
      slug: [v.required, (val) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(val) || 'Use apenas letras minúsculas, números e hífens.'],
      category: [v.required, v.min(2)],
      summary: [v.required, v.min(10)],
      project_url: [v.url]
    });
    if (!ok) return;
    const btn = e.currentTarget;
    setLoading(btn, true);
    try {
      const data = readForm(form);
      data.technologies = linesToArray(form.technologies.value);
      data.sort_order = Number(data.sort_order) || 0;
      if (data.result_verified && !data.result) data.result_verified = false;
      const saved = item
        ? await q(db('portfolio').update(data).eq('id', item.id).select().single())
        : await q(db('portfolio').insert({ ...data, created_by: ctx.profile.id }).select().single());
      toast.success('Projeto do portfólio salvo.');
      m.close();
      onSaved(saved);
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });
}

async function viewItem(view, id, stale) {
  mount(view, skeletonLines(8));
  const [p, images] = await Promise.all([
    q(db('portfolio').select('*').eq('id', id).maybeSingle()),
    q(db('portfolio_images').select('*').eq('portfolio_id', id).order('sort_order'))
  ]);
  if (stale()) return;
  if (!p) { mount(view, emptyState({ iconName: 'image', title: 'Item não encontrado', action: html`<a class="btn btn-ghost btn-sm" href="#portfolio">Voltar</a>` })); return; }

  mount(view, html`
    <div><a class="back-link" href="#portfolio">${icon('arrow-left')} Portfólio</a>
      <div class="detail-head"><div><div class="cell-sub">${p.category}</div><h2>${p.title}</h2></div>
        <div class="flex flex-wrap">
          ${p.is_published ? html`<a class="btn btn-ghost btn-sm" href="portfolio.html?projeto=${p.slug}" target="_blank" rel="noopener">${icon('external-link')} Ver no site</a>` : html`<span class="badge badge-gray">Rascunho</span>`}
          <button class="btn btn-ghost btn-sm" id="btn-toggle-pub">${p.is_published ? 'Despublicar' : 'Publicar'}</button>
          <button class="btn btn-primary btn-sm" id="btn-edit-pf">${icon('edit')} Editar</button>
          ${ctx.isAdmin ? html`<button class="btn btn-danger btn-sm" id="btn-del-pf" aria-label="Excluir">${icon('trash')}</button>` : ''}
        </div></div></div>
    <div class="panel-grid">
      <div class="panel"><div class="panel-head"><h3>Imagem de capa</h3></div><div class="panel-body stack">
        ${p.cover_url ? html`<img src="${p.cover_url}" alt="Capa de ${p.title}" style="width:100%;border-radius:12px">` : html`<p class="muted">Sem capa. Recomendado: 1600×900 px (WebP/JPG, até ${IMAGE_MAX_MB} MB).</p>`}
        <label class="btn btn-ghost btn-sm">${icon('upload')} ${p.cover_url ? 'Trocar capa' : 'Enviar capa'}<input type="file" id="cover-input" accept="${IMAGE_ACCEPT}" hidden></label>
      </div></div>
      <div class="panel"><div class="panel-head"><h3>Detalhes</h3></div><div class="panel-body"><dl class="dl">
        <dt>Resumo</dt><dd>${p.summary}</dd>
        <dt>Problema</dt><dd>${p.problem || '—'}</dd>
        <dt>Solução</dt><dd>${p.solution || '—'}</dd>
        <dt>Resultado</dt><dd>${p.result || '—'} ${p.result ? (p.result_verified ? html`<span class="badge badge-green no-dot">comprovado</span>` : html`<span class="badge badge-gray no-dot">não exibido</span>`) : ''}</dd>
        <dt>Tecnologias</dt><dd>${p.technologies.join(', ') || '—'}</dd>
      </dl></div></div>
    </div>
    <div class="panel"><div class="panel-head"><h3>Galeria (${images.length})</h3>
      <label class="btn btn-ghost btn-xs">${icon('plus')} Adicionar imagens<input type="file" id="gallery-input" accept="${IMAGE_ACCEPT}" multiple hidden></label></div>
      <div class="panel-body">${images.length ? html`<div class="entity-grid">${images.map((img) => html`<div class="entity-card">
        <img src="${img.image_url}" alt="${img.caption || ''}" loading="lazy" style="width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:10px">
        <input class="input input-sm" data-caption="${img.id}" maxlength="200" value="${img.caption || ''}" placeholder="Legenda (opcional)" aria-label="Legenda da imagem">
        <button class="btn btn-ghost btn-xs" data-del-img="${img.id}">${icon('trash')} Remover</button></div>`)}</div>`
        : html`<p class="muted">Nenhuma imagem na galeria.</p>`}</div></div>`);

  const reload = () => ctx.router.render();
  $('#btn-edit-pf').addEventListener('click', () => portfolioModal(p, reload));
  $('#btn-toggle-pub').addEventListener('click', async (e) => {
    setLoading(e.currentTarget, true);
    try { await q(db('portfolio').update({ is_published: !p.is_published }).eq('id', id)); toast.success(p.is_published ? 'Item despublicado.' : 'Item publicado no site.'); reload(); } catch (err) { toast.error(friendlyError(err)); setLoading(e.currentTarget, false); }
  });
  $('#btn-del-pf')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Excluir item do portfólio', message: `Excluir "${p.title}" e todas as suas imagens? Esta ação não pode ser desfeita.`, confirmText: 'Excluir', danger: true }))) return;
    try {
      await q(db('portfolio').delete().eq('id', id));
      await Promise.all([tryRemove(p.cover_path), ...images.map((i) => tryRemove(i.storage_path))]);
      toast.success('Item excluído.');
      location.hash = '#portfolio';
    } catch (err) { toast.error(friendlyError(err)); }
  });

  $('#cover-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const closeToast = toast.info('Enviando capa…', { timeout: 0 });
    try {
      const { path, url } = await uploadImage(file, `portfolio/${id}`);
      await q(db('portfolio').update({ cover_url: url, cover_path: path }).eq('id', id));
      await tryRemove(p.cover_path);
      toast.success('Capa atualizada.');
      reload();
    } catch (err) { toast.error(friendlyError(err)); } finally { closeToast(); }
  });

  $('#gallery-input').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    let ok = 0;
    for (const [i, file] of files.entries()) {
      try {
        const { path, url } = await uploadImage(file, `portfolio/${id}/galeria`);
        await q(db('portfolio_images').insert({ portfolio_id: id, image_url: url, storage_path: path, sort_order: images.length + i + 1 }));
        ok += 1;
      } catch (err) { toast.error(`${file.name}: ${friendlyError(err)}`); }
    }
    if (ok) toast.success(`${ok} imagem(ns) adicionada(s).`);
    reload();
  });

  view.querySelectorAll('[data-caption]').forEach((inp) => inp.addEventListener('change', async () => {
    try { await q(db('portfolio_images').update({ caption: inp.value.trim() || null }).eq('id', inp.dataset.caption)); toast.success('Legenda salva.'); } catch (err) { toast.error(friendlyError(err)); }
  }));
  view.querySelectorAll('[data-del-img]').forEach((b) => b.addEventListener('click', async () => {
    const img = images.find((x) => x.id === b.dataset.delImg);
    if (!(await confirmDialog({ title: 'Remover imagem', message: 'Remover esta imagem da galeria?', confirmText: 'Remover', danger: true }))) return;
    try { await q(db('portfolio_images').delete().eq('id', img.id)); await tryRemove(img.storage_path); reload(); } catch (err) { toast.error(friendlyError(err)); }
  }));
}

/* ================================================================== */
/* DEPOIMENTOS                                                         */
/* ================================================================== */
export async function viewTestimonials(view, _p, stale) {
  mount(view, skeletonLines(6));
  const rows = await q(db('testimonials').select('*').order('created_at', { ascending: false }));
  if (stale()) return;
  mount(view, html`
    ${pageHead('Depoimentos', 'Cadastre somente avaliações reais, com autorização do cliente. A seção do site só aparece quando houver depoimentos publicados.', html`<button class="btn btn-primary btn-sm" id="btn-new-tm">${icon('plus')} Novo depoimento</button>`)}
    <div class="panel">${rows.length ? html`<div class="list">${rows.map((t) => html`<div class="list-item">
      ${icon('quote')}
      <div class="grow"><div class="title">${t.author_name}${t.company ? ` — ${t.company}` : ''} ${t.rating ? html`<span class="muted small">${'★'.repeat(t.rating)}</span>` : ''}</div>
        <div class="sub">${t.content.slice(0, 160)}${t.content.length > 160 ? '…' : ''}</div>
        <div class="sub">${t.consent ? 'Autorização registrada' : 'Sem autorização — não pode ser publicado'} · ${date(t.created_at)}</div></div>
      ${t.is_published ? html`<span class="badge badge-green">Publicado</span>` : html`<span class="badge badge-gray">Oculto</span>`}
      <button class="btn btn-ghost btn-xs" data-edit="${t.id}">${icon('edit')}</button>
      <button class="btn btn-ghost btn-xs" data-del="${t.id}" aria-label="Excluir depoimento">${icon('trash')}</button>
    </div>`)}</div>` : html`<div class="panel-body">${emptyState({ iconName: 'quote', title: 'Nenhum depoimento', text: 'Quando um cliente enviar uma avaliação e autorizar a publicação, cadastre aqui.' })}</div>`}</div>`);

  const reload = () => ctx.router.render();
  $('#btn-new-tm').addEventListener('click', () => testimonialModal(null, reload));
  view.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => testimonialModal(rows.find((t) => t.id === b.dataset.edit), reload)));
  view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Excluir depoimento', message: 'Excluir este depoimento?', confirmText: 'Excluir', danger: true }))) return;
    try { await q(db('testimonials').delete().eq('id', b.dataset.del)); reload(); } catch (err) { toast.error(friendlyError(err)); }
  }));
}

async function testimonialModal(item, onSaved) {
  const clients = await clientOptions();
  const t = item || {};
  const m = openModal({
    title: item ? 'Editar depoimento' : 'Novo depoimento',
    body: html`<form class="form" id="tm-form" novalidate>
      <div class="form-row">
        <div class="field"><label for="tm-name">Nome do autor <span class="req">*</span></label><input class="input" id="tm-name" name="author_name" maxlength="120" value="${t.author_name || ''}"><span class="field-error"></span></div>
        <div class="field"><label for="tm-role">Cargo</label><input class="input" id="tm-role" name="author_role" maxlength="120" value="${t.author_role || ''}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="tm-company">Empresa</label><input class="input" id="tm-company" name="company" maxlength="120" value="${t.company || ''}"></div>
        <div class="field"><label for="tm-rating">Nota</label><select class="select" id="tm-rating" name="rating"><option value="">Sem nota</option>${[5, 4, 3, 2, 1].map((n) => html`<option value="${n}" ${t.rating === n ? 'selected' : ''}>${n} estrela(s)</option>`)}</select></div>
      </div>
      <div class="field"><label for="tm-client">Cliente vinculado</label><select class="select" id="tm-client" name="client_id"><option value="">Nenhum</option>${clients.map((c) => html`<option value="${c.id}" ${t.client_id === c.id ? 'selected' : ''}>${c.name}</option>`)}</select></div>
      <div class="field"><label for="tm-content">Depoimento <span class="req">*</span></label><textarea class="textarea" id="tm-content" name="content" maxlength="1500" rows="4">${t.content || ''}</textarea><span class="field-error"></span></div>
      <label class="checkbox"><input type="checkbox" name="consent" ${t.consent ? 'checked' : ''}> <span>O cliente autorizou a publicação deste depoimento</span></label>
      <label class="checkbox"><input type="checkbox" name="is_published" ${t.is_published ? 'checked' : ''}> <span>Publicar no site</span></label>
      <span class="field-error" id="tm-pub-error"></span>
    </form>`,
    footer: html`<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="tm-save">Salvar</button>`
  });
  const form = $('#tm-form', m.el);
  liveClear(form);
  $('#tm-save', m.el).addEventListener('click', async (e) => {
    if (!validate(form, { author_name: [v.required, v.min(2)], content: [v.required, v.min(10)] })) return;
    if (form.is_published.checked && !form.consent.checked) {
      $('#tm-pub-error', m.el).textContent = 'Só é possível publicar com autorização do cliente.';
      return;
    }
    const btn = e.currentTarget;
    setLoading(btn, true);
    try {
      const data = readForm(form);
      data.rating = data.rating ? Number(data.rating) : null;
      if (item) await q(db('testimonials').update(data).eq('id', item.id));
      else await q(db('testimonials').insert(data));
      toast.success('Depoimento salvo.');
      m.close();
      onSaved();
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });
}
