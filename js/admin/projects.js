/** Gestão de projetos: criação, etapas, progresso, tarefas, atualizações e arquivos. */
import { html, mount, $, debounce } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, skeletonLines, skeletonCards, emptyState, openModal, confirmDialog } from '../core/ui.js';
import { date, dateTime } from '../core/format.js';
import { PROJECT_STATUS, STAGE_STATUS, TASK_STATUS, badge } from '../core/status.js';
import { validate, validators as v, liveClear } from '../core/validation.js';
import { friendlyError } from '../core/supabase.js';
import { q, db } from '../core/data.js';
import { ctx, pageHead, searchTerm, readForm, clientOptions } from './context.js';
import { filesList, bindFileActions, uploadClientFileModal } from './files-ui.js';

const filters = { status: 'active', search: '' };

export async function viewProjects(view, id, stale) {
  if (id) return viewProject(view, id, stale);
  mount(view, html`
    ${pageHead('Projetos', 'Acompanhe e atualize os projetos contratados.', html`<button class="btn btn-primary btn-sm" id="btn-new-project">${icon('plus')} Novo projeto</button>`)}
    <div class="toolbar">
      <input class="input search" type="search" id="pr-search" placeholder="Buscar projeto" value="${filters.search}" aria-label="Buscar projetos">
      <select class="select" id="pr-status" aria-label="Status">
        <option value="active" ${filters.status === 'active' ? 'selected' : ''}>Em aberto</option><option value="" ${filters.status === '' ? 'selected' : ''}>Todos</option>
        ${Object.entries(PROJECT_STATUS).map(([k, [l]]) => html`<option value="${k}" ${filters.status === k ? 'selected' : ''}>${l}</option>`)}
      </select>
    </div>
    <div id="projects-grid"></div>`);

  const load = async () => {
    mount($('#projects-grid'), html`<div class="entity-grid">${skeletonCards(3)}</div>`);
    let query = db('projects').select('id, name, status, progress, start_date, due_date, clients(name, company)').order('created_at', { ascending: false }).limit(200);
    if (filters.status === 'active') query = query.in('status', ['planning', 'in_progress', 'review', 'paused']);
    else if (filters.status) query = query.eq('status', filters.status);
    const term = searchTerm(filters.search);
    if (term) query = query.ilike('name', `%${term}%`);
    const rows = await q(query);
    if (stale()) return;
    mount($('#projects-grid'), rows.length ? html`<div class="entity-grid">${rows.map((p) => html`
      <a class="entity-card" href="#projetos/${p.id}">
        <div class="top"><div><h3>${p.name}</h3><div class="cell-sub">${p.clients?.name || ''}</div></div>${badge(PROJECT_STATUS, p.status)}</div>
        <div><div class="progress-label"><span>Progresso</span><span>${p.progress}%</span></div><div class="progress"><span style="width:${Number(p.progress) || 0}%"></span></div></div>
        <div class="meta"><span>${icon('calendar')} ${date(p.start_date)}</span><span>${icon('target')} ${date(p.due_date)}</span></div>
      </a>`)}</div>` : emptyState({ iconName: 'briefcase', title: 'Nenhum projeto encontrado', text: 'Crie um projeto ou gere a partir de uma proposta aprovada.' }));
  };
  $('#pr-search').addEventListener('input', debounce((e) => { filters.search = e.target.value; load(); }, 350));
  $('#pr-status').addEventListener('change', (e) => { filters.status = e.target.value; load(); });
  $('#btn-new-project').addEventListener('click', () => projectModal(null, {}, (p) => { location.hash = `#projetos/${p.id}`; }));
  await load();
}

/** Modal de criação/edição de projeto. */
export async function projectModal(project, defaults = {}, onSaved) {
  const clients = await clientOptions();
  const p = project || {};
  const today = new Date().toISOString().slice(0, 10);
  let due = p.due_date || '';
  if (!project && defaults.days) {
    const d = new Date();
    d.setDate(d.getDate() + Number(defaults.days));
    due = d.toISOString().slice(0, 10);
  }
  const clientId = p.client_id || defaults.clientId || '';
  const m = openModal({
    title: project ? 'Editar projeto' : 'Novo projeto',
    size: 'lg',
    body: html`<form class="form" id="project-form" novalidate>
      <div class="form-row">
        <div class="field"><label for="pj-client">Cliente <span class="req">*</span></label><select class="select" id="pj-client" name="client_id" ${project ? 'disabled' : ''}><option value="">Selecione…</option>${clients.map((c) => html`<option value="${c.id}" ${clientId === c.id ? 'selected' : ''}>${c.name}${c.company ? ` — ${c.company}` : ''}</option>`)}</select><span class="field-error"></span></div>
        <div class="field"><label for="pj-proposal">Proposta vinculada</label><select class="select" id="pj-proposal" name="proposal_id"><option value="">Nenhuma</option></select></div>
      </div>
      <div class="field"><label for="pj-name">Nome do projeto <span class="req">*</span></label><input class="input" id="pj-name" name="name" maxlength="160" value="${p.name || defaults.name || ''}"><span class="field-error"></span></div>
      <div class="field"><label for="pj-desc">Descrição</label><textarea class="textarea" id="pj-desc" name="description" maxlength="5000" rows="4">${p.description || defaults.description || ''}</textarea></div>
      <div class="form-row form-row-3">
        <div class="field"><label for="pj-status">Status</label><select class="select" id="pj-status" name="status">${Object.entries(PROJECT_STATUS).map(([k, [l]]) => html`<option value="${k}" ${(p.status || 'planning') === k ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="field"><label for="pj-start">Data de início</label><input class="input" type="date" id="pj-start" name="start_date" value="${p.start_date || (project ? '' : today)}"></div>
        <div class="field"><label for="pj-due">Previsão de entrega</label><input class="input" type="date" id="pj-due" name="due_date" value="${due}"><span class="field-error"></span></div>
      </div>
    </form>`,
    footer: html`<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="pj-save">Salvar</button>`
  });
  const form = $('#project-form', m.el);
  liveClear(form);

  const loadProposals = async (cid) => {
    if (!cid) { mount(form.proposal_id, html`<option value="">Nenhuma</option>`); return; }
    const props = await q(db('proposals').select('id, number, title, status').eq('client_id', cid).in('status', ['approved', 'sent', 'viewed', 'changes_requested']).order('created_at', { ascending: false }));
    const selected = p.proposal_id || defaults.proposalId || '';
    mount(form.proposal_id, html`<option value="">Nenhuma</option>${props.map((x) => html`<option value="${x.id}" ${selected === x.id ? 'selected' : ''}>${x.number} — ${x.title}</option>`)}`);
  };
  loadProposals(clientId).catch(() => null);
  form.client_id.addEventListener('change', (e) => loadProposals(e.target.value));

  $('#pj-save', m.el).addEventListener('click', async (e) => {
    const ok = validate(form, {
      client_id: project ? [] : [v.required],
      name: [v.required, v.min(3)],
      due_date: [(val) => !val || !form.start_date.value || val >= form.start_date.value || 'A entrega deve ser posterior ao início.']
    });
    if (!ok) return;
    const btn = e.currentTarget;
    setLoading(btn, true);
    try {
      const data = readForm(form);
      const saved = project
        ? await q(db('projects').update(data).eq('id', project.id).select().single())
        : await q(db('projects').insert({ ...data, created_by: ctx.profile.id }).select().single());
      toast.success('Projeto salvo.');
      m.close();
      onSaved?.(saved);
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });
}

async function viewProject(view, id, stale) {
  mount(view, skeletonLines(10));
  const [p, stages, tasks, updates, files] = await Promise.all([
    q(db('projects').select('*, clients(id, name, company), proposals(id, number)').eq('id', id).maybeSingle()),
    q(db('project_stages').select('*').eq('project_id', id).order('sort_order')),
    q(db('project_tasks').select('*').eq('project_id', id).order('created_at')),
    q(db('project_updates').select('*, profiles:created_by(full_name)').eq('project_id', id).order('created_at', { ascending: false })),
    q(db('attachments').select('*').eq('project_id', id).order('created_at', { ascending: false }))
  ]);
  if (stale()) return;
  if (!p) { mount(view, emptyState({ iconName: 'briefcase', title: 'Projeto não encontrado', action: html`<a class="btn btn-ghost btn-sm" href="#projetos">Voltar</a>` })); return; }
  const stageProgress = stages.length ? Math.round((stages.filter((s) => s.status === 'done').length / stages.length) * 100) : null;

  mount(view, html`
    <div><a class="back-link" href="#projetos">${icon('arrow-left')} Projetos</a>
      <div class="detail-head"><div><div class="cell-sub"><a class="link" href="#clientes/${p.clients?.id}">${p.clients?.name}</a>${p.proposals ? html` · <a class="link" href="#propostas/${p.proposals.id}">${p.proposals.number}</a>` : ''}</div><h2>${p.name}</h2></div>
        <div class="flex flex-wrap">${badge(PROJECT_STATUS, p.status)}
          <button class="btn btn-primary btn-sm" id="btn-edit-project">${icon('edit')} Editar</button>
          ${ctx.isAdmin ? html`<button class="btn btn-danger btn-sm" id="btn-delete-project" title="Excluir projeto">${icon('trash')}</button>` : ''}</div></div></div>

    <div class="panel"><div class="panel-body">
      <div class="flex flex-wrap items-center justify-between">
        <div class="grow" style="flex:1;min-width:240px">
          <div class="progress-label"><span>Progresso do projeto</span><span id="prog-label">${p.progress}%</span></div>
          <input type="range" min="0" max="100" step="5" value="${p.progress}" id="prog-range" class="w-full" aria-label="Progresso do projeto" style="accent-color:#8b5cf6">
        </div>
        <div class="flex flex-wrap">
          ${stageProgress !== null ? html`<button class="btn btn-ghost btn-sm" id="btn-prog-stages" title="Usar percentual de etapas concluídas">${icon('layers')} Pelas etapas (${stageProgress}%)</button>` : ''}
          <button class="btn btn-primary btn-sm" id="btn-save-prog">Salvar progresso</button>
        </div>
      </div>
      <div class="flex flex-wrap mt-2 small muted"><span>${icon('calendar')} Início: ${date(p.start_date)}</span><span>${icon('target')} Entrega: ${date(p.due_date)}</span>${p.completed_at ? html`<span>${icon('check-circle')} Concluído em ${dateTime(p.completed_at)}</span>` : ''}</div>
    </div></div>

    <div class="panel-grid">
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Etapas</h3><button class="btn btn-ghost btn-xs" id="btn-add-stage">${icon('plus')} Nova etapa</button></div><div class="panel-body">
          ${stages.length ? html`<div class="stage-list">${stages.map((s) => html`<div class="stage with-controls ${s.status}">
            <span class="dot">${icon('check')}</span>
            <div class="grow"><strong>${s.sort_order}. ${s.name}</strong>${s.description ? html`<div class="cell-sub">${s.description}</div>` : ''}${s.due_date ? html`<div class="cell-sub">Prazo ${date(s.due_date)}</div>` : ''}</div>
            <select class="select input-sm" data-stage-status="${s.id}" aria-label="Status da etapa" style="width:auto">${Object.entries(STAGE_STATUS).map(([k, [l]]) => html`<option value="${k}" ${s.status === k ? 'selected' : ''}>${l}</option>`)}</select>
            <button class="btn btn-ghost btn-xs" data-edit-stage="${s.id}" aria-label="Editar etapa">${icon('edit')}</button>
            <button class="btn btn-ghost btn-xs" data-del-stage="${s.id}" aria-label="Excluir etapa">${icon('trash')}</button>
          </div>`)}</div>` : html`<p class="muted">Defina as etapas do projeto para o cliente acompanhar.</p>`}
        </div></div>

        <div class="panel"><div class="panel-head"><h3>Tarefas</h3><button class="btn btn-ghost btn-xs" id="btn-add-task">${icon('plus')} Nova tarefa</button></div>
          ${tasks.length ? html`<div class="list">${tasks.map((t) => html`<div class="list-item with-controls">
            ${icon(t.status === 'done' ? 'check-circle' : 'clock')}
            <div class="grow"><div class="title">${t.title}</div><div class="sub">${stages.find((s) => s.id === t.stage_id)?.name || 'Sem etapa'}${t.due_date ? ` · prazo ${date(t.due_date)}` : ''} · ${t.is_visible_to_client ? 'visível ao cliente' : 'interna'}</div></div>
            <select class="select input-sm" data-task-status="${t.id}" aria-label="Status da tarefa" style="width:auto">${Object.entries(TASK_STATUS).map(([k, [l]]) => html`<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`)}</select>
            <button class="btn btn-ghost btn-xs" data-edit-task="${t.id}" aria-label="Editar tarefa">${icon('edit')}</button>
            <button class="btn btn-ghost btn-xs" data-del-task="${t.id}" aria-label="Excluir tarefa">${icon('trash')}</button>
          </div>`)}</div>` : html`<div class="panel-body muted">Nenhuma tarefa cadastrada.</div>`}
        </div>
      </div>

      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Registrar atualização</h3></div><div class="panel-body">
          <form class="form" id="update-form" novalidate>
            <div class="field"><label for="up-title">Título</label><input class="input" id="up-title" name="title" maxlength="160" placeholder="Ex.: Módulo de cadastro concluído"><span class="field-error"></span></div>
            <div class="field"><label for="up-content">Descrição</label><textarea class="textarea" id="up-content" name="content" maxlength="5000" rows="3"></textarea><span class="field-error"></span></div>
            <label class="checkbox"><input type="checkbox" name="is_internal"> <span>Atualização interna (não visível ao cliente)</span></label>
            <div><button class="btn btn-primary btn-sm" type="submit">${icon('send')} Publicar</button></div>
          </form>
        </div></div>
        <div class="panel"><div class="panel-head"><h3>Histórico de atualizações</h3></div><div class="panel-body">
          ${updates.length ? html`<div class="timeline">${updates.map((u) => html`<div class="timeline-item">
            <div class="what">${u.title} ${u.is_internal ? html`<span class="badge badge-gray no-dot">Interna</span>` : ''} <button class="btn btn-ghost btn-xs" data-del-update="${u.id}" aria-label="Excluir atualização">${icon('trash')}</button></div>
            <div class="when">${dateTime(u.created_at)}${u.profiles?.full_name ? ` · ${u.profiles.full_name}` : ''}</div><div class="note">${u.content}</div></div>`)}</div>`
            : html`<p class="muted">Nenhuma atualização registrada.</p>`}
        </div></div>
        <div class="panel"><div class="panel-head"><h3>Arquivos</h3><button class="btn btn-ghost btn-xs" id="btn-upload-project">${icon('upload')} Enviar</button></div>${filesList(files)}</div>
      </div>
    </div>`);

  const reload = () => ctx.router.render();

  $('#btn-edit-project').addEventListener('click', () => projectModal(p, {}, reload));
  $('#btn-delete-project')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Excluir projeto', message: `Excluir "${p.name}" com etapas, tarefas, atualizações e registros de arquivos? Esta ação não pode ser desfeita.`, confirmText: 'Excluir', danger: true }))) return;
    try { await q(db('projects').delete().eq('id', id)); toast.success('Projeto excluído.'); location.hash = '#projetos'; } catch (err) { toast.error(friendlyError(err)); }
  });

  // Progresso
  const range = $('#prog-range');
  range.addEventListener('input', () => { $('#prog-label').textContent = `${range.value}%`; });
  $('#btn-prog-stages')?.addEventListener('click', () => { range.value = stageProgress; $('#prog-label').textContent = `${stageProgress}%`; });
  $('#btn-save-prog').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setLoading(btn, true);
    try { await q(db('projects').update({ progress: Number(range.value) }).eq('id', id)); toast.success('Progresso atualizado.'); } catch (err) { toast.error(friendlyError(err)); } finally { setLoading(btn, false); }
  });

  // Etapas
  const stageModal = (stage) => {
    const s = stage || {};
    const m = openModal({
      title: stage ? 'Editar etapa' : 'Nova etapa',
      body: html`<form class="form" id="stage-form" novalidate>
        <div class="field"><label for="st-name">Nome <span class="req">*</span></label><input class="input" id="st-name" name="name" maxlength="120" value="${s.name || ''}"><span class="field-error"></span></div>
        <div class="field"><label for="st-desc">Descrição</label><textarea class="textarea" id="st-desc" name="description" maxlength="2000" rows="3">${s.description || ''}</textarea></div>
        <div class="form-row form-row-3">
          <div class="field"><label for="st-order">Ordem</label><input class="input" type="number" min="0" id="st-order" name="sort_order" value="${s.sort_order ?? stages.length + 1}"></div>
          <div class="field"><label for="st-status">Status</label><select class="select" id="st-status" name="status">${Object.entries(STAGE_STATUS).map(([k, [l]]) => html`<option value="${k}" ${(s.status || 'pending') === k ? 'selected' : ''}>${l}</option>`)}</select></div>
          <div class="field"><label for="st-due">Prazo</label><input class="input" type="date" id="st-due" name="due_date" value="${s.due_date || ''}"></div>
        </div></form>`,
      footer: html`<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="st-save">Salvar</button>`
    });
    const form = $('#stage-form', m.el);
    $('#st-save', m.el).addEventListener('click', async (e) => {
      if (!validate(form, { name: [v.required, v.min(2)] })) return;
      setLoading(e.currentTarget, true);
      try {
        const data = readForm(form);
        data.sort_order = Number(data.sort_order) || 0;
        if (stage) await q(db('project_stages').update(data).eq('id', stage.id));
        else await q(db('project_stages').insert({ ...data, project_id: id }));
        m.close(); toast.success('Etapa salva.'); reload();
      } catch (err) { toast.error(friendlyError(err)); setLoading(e.currentTarget, false); }
    });
  };
  $('#btn-add-stage').addEventListener('click', () => stageModal(null));
  view.querySelectorAll('[data-edit-stage]').forEach((b) => b.addEventListener('click', () => stageModal(stages.find((s) => s.id === b.dataset.editStage))));
  view.querySelectorAll('[data-stage-status]').forEach((sel) => sel.addEventListener('change', async () => {
    try { await q(db('project_stages').update({ status: sel.value }).eq('id', sel.dataset.stageStatus)); toast.success('Etapa atualizada.'); reload(); } catch (err) { toast.error(friendlyError(err)); }
  }));
  view.querySelectorAll('[data-del-stage]').forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Excluir etapa', message: 'As tarefas desta etapa ficarão sem etapa.', confirmText: 'Excluir', danger: true }))) return;
    try { await q(db('project_stages').delete().eq('id', b.dataset.delStage)); reload(); } catch (err) { toast.error(friendlyError(err)); }
  }));

  // Tarefas
  const taskModal = (task) => {
    const t = task || {};
    const m = openModal({
      title: task ? 'Editar tarefa' : 'Nova tarefa',
      body: html`<form class="form" id="task-form" novalidate>
        <div class="field"><label for="tk-title">Título <span class="req">*</span></label><input class="input" id="tk-title" name="title" maxlength="200" value="${t.title || ''}"><span class="field-error"></span></div>
        <div class="field"><label for="tk-desc">Descrição</label><textarea class="textarea" id="tk-desc" name="description" maxlength="3000" rows="3">${t.description || ''}</textarea></div>
        <div class="form-row form-row-3">
          <div class="field"><label for="tk-stage">Etapa</label><select class="select" id="tk-stage" name="stage_id"><option value="">Sem etapa</option>${stages.map((s) => html`<option value="${s.id}" ${t.stage_id === s.id ? 'selected' : ''}>${s.name}</option>`)}</select></div>
          <div class="field"><label for="tk-status">Status</label><select class="select" id="tk-status" name="status">${Object.entries(TASK_STATUS).map(([k, [l]]) => html`<option value="${k}" ${(t.status || 'todo') === k ? 'selected' : ''}>${l}</option>`)}</select></div>
          <div class="field"><label for="tk-due">Prazo</label><input class="input" type="date" id="tk-due" name="due_date" value="${t.due_date || ''}"></div>
        </div>
        <label class="checkbox"><input type="checkbox" name="is_visible_to_client" ${t.is_visible_to_client ? 'checked' : ''}> <span>Visível para o cliente</span></label>
      </form>`,
      footer: html`<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="tk-save">Salvar</button>`
    });
    const form = $('#task-form', m.el);
    $('#tk-save', m.el).addEventListener('click', async (e) => {
      if (!validate(form, { title: [v.required, v.min(2)] })) return;
      setLoading(e.currentTarget, true);
      try {
        const data = readForm(form);
        if (task) await q(db('project_tasks').update(data).eq('id', task.id));
        else await q(db('project_tasks').insert({ ...data, project_id: id, created_by: ctx.profile.id }));
        m.close(); toast.success('Tarefa salva.'); reload();
      } catch (err) { toast.error(friendlyError(err)); setLoading(e.currentTarget, false); }
    });
  };
  $('#btn-add-task').addEventListener('click', () => taskModal(null));
  view.querySelectorAll('[data-edit-task]').forEach((b) => b.addEventListener('click', () => taskModal(tasks.find((t) => t.id === b.dataset.editTask))));
  view.querySelectorAll('[data-task-status]').forEach((sel) => sel.addEventListener('change', async () => {
    try { await q(db('project_tasks').update({ status: sel.value }).eq('id', sel.dataset.taskStatus)); toast.success('Tarefa atualizada.'); } catch (err) { toast.error(friendlyError(err)); }
  }));
  view.querySelectorAll('[data-del-task]').forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Excluir tarefa', message: 'Excluir esta tarefa?', confirmText: 'Excluir', danger: true }))) return;
    try { await q(db('project_tasks').delete().eq('id', b.dataset.delTask)); reload(); } catch (err) { toast.error(friendlyError(err)); }
  }));

  // Atualizações
  const uf = $('#update-form');
  liveClear(uf);
  uf.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(uf, { title: [v.required, v.min(2)], content: [v.required] })) return;
    const btn = uf.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      await q(db('project_updates').insert({ project_id: id, title: uf.title.value.trim(), content: uf.content.value.trim(), is_internal: uf.is_internal.checked, created_by: ctx.profile.id }));
      toast.success(uf.is_internal.checked ? 'Atualização interna registrada.' : 'Atualização publicada. O cliente foi notificado.');
      reload();
    } catch (err) { toast.error(friendlyError(err)); setLoading(btn, false); }
  });
  view.querySelectorAll('[data-del-update]').forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Excluir atualização', message: 'Excluir esta atualização do histórico?', confirmText: 'Excluir', danger: true }))) return;
    try { await q(db('project_updates').delete().eq('id', b.dataset.delUpdate)); reload(); } catch (err) { toast.error(friendlyError(err)); }
  }));

  // Arquivos
  $('#btn-upload-project').addEventListener('click', () => uploadClientFileModal({ clientId: p.client_id, projectId: id, onDone: reload }));
  bindFileActions(view, reload);
}
