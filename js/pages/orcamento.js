/**
 * Solicitação de orçamento em 4 etapas.
 *
 * Fluxo:
 *  1. Validação no navegador (etapa a etapa).
 *  2. Envio para a função SQL public.submit_lead (que valida novamente,
 *     aplica anti-spam e gera o protocolo).
 *  3. Upload dos anexos para o bucket privado "lead-attachments" usando o
 *     token temporário devolvido pela função, e registro de cada anexo.
 *  4. Exibição do protocolo. Os administradores são notificados pelo banco
 *     (notificações internas) e, se configurado, por e-mail (Edge Function).
 */
import { initLayout, track } from '../core/layout.js';
import { html, mount, $, $$, formToObject, qs } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, copyText } from '../core/ui.js';
import { validate, validators as v, liveClear, setFieldError } from '../core/validation.js';
import { maskPhone, fileSize, whatsappLink } from '../core/format.js';
import { BUDGET_RANGES, DEADLINES, SEGMENTS } from '../core/status.js';
import { fetchServices } from '../core/content.js';
import { supabase, requireSupabase, friendlyError } from '../core/supabase.js';
import { getSession, getProfile } from '../core/auth.js';
import { checkFile, safeFileName, DOC_ACCEPT } from '../core/files.js';
import { CONFIG } from '../config.js';

initLayout();

const DRAFT_KEY = 'caiosystem:orcamento';
const form = $('#quote-form');
const steps = $$('.quote-step', form);
const stepperItems = $$('#stepper li');
const btnPrev = $('#btn-prev');
const btnNext = $('#btn-next');
const btnSubmit = $('#btn-submit');
const maxFiles = CONFIG.uploads.leadMaxFiles;
const maxMB = CONFIG.uploads.leadMaxMB;
let step = 1;
let files = [];
let services = [];
let servicesSource = 'local';

liveClear(form);

/* ---------------- Opções ---------------- */
mount(form.segment, html`<option value="">Selecione…</option>${SEGMENTS.map((s) => html`<option>${s}</option>`)}`);
mount(form.deadline, html`<option value="">Selecione…</option>${DEADLINES.map((d) => html`<option>${d}</option>`)}`);
mount($('#budget-options'), html`${BUDGET_RANGES.map((b, i) => html`
  <label class="option-card"><input type="radio" name="budget_range" value="${b}" ${i === 0 ? '' : ''}><span>${b}</span></label>`)}`);
mount($('#drop-hint'), `Até ${maxFiles} arquivos de no máximo ${maxMB} MB (PDF, imagens, Word, Excel, PowerPoint ou TXT).`);
$('#file-input').accept = DOC_ACCEPT;

async function loadServices() {
  const res = await fetchServices();
  services = res.items;
  servicesSource = res.source;
  const pre = qs('servico');
  mount(form.service, html`<option value="">Selecione…</option>
    ${services.map((s) => html`<option value="${s.slug}" ${s.slug === pre ? 'selected' : ''}>${s.title}</option>`)}
    <option value="outro">Outro / ainda não sei</option>`);
  restoreDraft();
}

/* ---------------- Rascunho (apenas nesta aba) ---------------- */
function saveDraft() {
  const data = formToObject(form);
  delete data.website;
  data.budget_range = form.querySelector('[name=budget_range]:checked')?.value || '';
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(data)); } catch { /* armazenamento indisponível */ }
}
function restoreDraft() {
  let data;
  try { data = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); } catch { data = null; }
  if (!data) return;
  for (const [k, val] of Object.entries(data)) {
    if (k === 'budget_range') {
      const r = [...form.querySelectorAll('[name=budget_range]')].find((x) => x.value === val);
      if (r) r.checked = true;
    } else if (form.elements[k] && !(k === 'service' && qs('servico')) && form.elements[k].type !== 'checkbox') {
      form.elements[k].value = val;
    }
  }
  updateCounter();
}
form.addEventListener('input', saveDraft);
form.addEventListener('change', saveDraft);

/* ---------------- Pré-preenchimento para clientes logados ---------------- */
async function prefill() {
  if (!(await getSession())) return;
  $('#login-hint')?.closest('.card')?.remove();
  try {
    const p = await getProfile();
    if (!p) return;
    if (!form.full_name.value) form.full_name.value = p.full_name || '';
    if (!form.email.value) form.email.value = p.email || '';
    if (!form.phone.value && p.phone) form.phone.value = maskPhone(p.phone);
    if (!form.company.value && p.company) form.company.value = p.company;
  } catch { /* segue sem pré-preenchimento */ }
}

/* ---------------- Máscaras e contadores ---------------- */
form.phone.addEventListener('input', (e) => { e.target.value = maskPhone(e.target.value); });
function updateCounter() {
  const el = $('[data-count=problem_description]');
  if (el) el.textContent = String(form.problem_description.value.length);
}
form.problem_description.addEventListener('input', updateCounter);

/* ---------------- Etapas ---------------- */
const RULES = {
  1: { full_name: [v.required, v.min(3), v.fullName], email: [v.required, v.email], phone: [v.required, v.phone], segment: [v.required] },
  2: { service: [v.required], problem_description: [v.required, v.min(20), v.max(5000)], project_goal: [v.required, v.min(10), v.max(3000)] },
  3: { budget_range: [v.required], deadline: [v.required] },
  4: { consent: [v.checked] }
};

function goTo(n) {
  step = n;
  steps.forEach((s) => s.classList.toggle('is-active', Number(s.dataset.step) === n));
  stepperItems.forEach((li, i) => {
    li.classList.toggle('is-active', i + 1 === n);
    li.classList.toggle('is-done', i + 1 < n);
    li.setAttribute('aria-current', i + 1 === n ? 'step' : 'false');
  });
  btnPrev.hidden = n === 1;
  btnNext.hidden = n === 4;
  btnSubmit.hidden = n !== 4;
  if (n === 4) renderReview();
  $('#quote-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  steps[n - 1].querySelector('input:not([type=radio]):not([type=checkbox]), select, textarea')?.focus({ preventScroll: true });
}

btnNext.addEventListener('click', () => {
  const current = steps[step - 1];
  if (!validate(current, RULES[step])) return;
  goTo(step + 1);
});
btnPrev.addEventListener('click', () => goTo(step - 1));
stepperItems.forEach((li, i) => li.addEventListener('click', () => { if (i + 1 < step) goTo(i + 1); }));

/* ---------------- Anexos ---------------- */
const drop = $('#dropzone');
const fileInput = $('#file-input');
function addFiles(list) {
  for (const f of list) {
    if (files.length >= maxFiles) { toast.warning(`Limite de ${maxFiles} arquivos.`); break; }
    const err = checkFile(f, { maxMB });
    if (err) { toast.error(err); continue; }
    if (files.some((x) => x.name === f.name && x.size === f.size)) continue;
    files.push(f);
  }
  renderFiles();
}
function renderFiles() {
  mount($('#file-list'), html`${files.map((f, i) => html`
    <div class="file-item">${icon('file')}<span class="name">${f.name}</span><span class="size">${fileSize(f.size)}</span>
      <button type="button" class="btn btn-ghost btn-xs" data-remove="${i}" aria-label="Remover ${f.name}">${icon('x')}</button></div>`)}`);
}
drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-dragover'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-dragover'); }));
drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
$('#file-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-remove]');
  if (!b) return;
  files.splice(Number(b.dataset.remove), 1);
  renderFiles();
});

/* ---------------- Revisão ---------------- */
function serviceLabel() {
  const val = form.service.value;
  if (val === 'outro') return 'Outro / ainda não sei';
  return services.find((s) => s.slug === val)?.title || '';
}
function renderReview() {
  const d = formToObject(form);
  const budget = form.querySelector('[name=budget_range]:checked')?.value || '';
  const row = (label, value) => (value ? html`<dt>${label}</dt><dd>${value}</dd>` : '');
  const edit = (n) => html`<button type="button" class="btn btn-ghost btn-xs" data-goto="${n}">${icon('edit')} Editar</button>`;
  mount($('#review'), html`
    <div class="review-group"><h3>Seus dados ${edit(1)}</h3><dl class="dl">
      ${row('Nome', d.full_name)}${row('E-mail', d.email)}${row('Telefone', d.phone)}${row('Empresa', d.company)}${row('Segmento', d.segment)}</dl></div>
    <div class="review-group"><h3>Projeto ${edit(2)}</h3><dl class="dl">
      ${row('Serviço', serviceLabel())}${row('Problema', d.problem_description)}${row('Objetivo', d.project_goal)}${row('Funcionalidades', d.desired_features)}</dl></div>
    <div class="review-group"><h3>Investimento e prazo ${edit(3)}</h3><dl class="dl">
      ${row('Investimento', budget)}${row('Prazo', d.deadline)}${row('Anexos', files.length ? files.map((f) => f.name).join(', ') : 'Nenhum')}</dl></div>`);
}
$('#review').addEventListener('click', (e) => {
  const b = e.target.closest('[data-goto]');
  if (b) goTo(Number(b.dataset.goto));
});

/* ---------------- Envio ---------------- */
async function uploadAttachments(token) {
  const sb = requireSupabase();
  let failed = 0;
  for (const f of files) {
    const path = `${token}/${Date.now()}-${safeFileName(f.name)}`;
    const up = await sb.storage.from('lead-attachments').upload(path, f, { contentType: f.type, upsert: false });
    if (up.error) { failed++; continue; }
    const reg = await sb.rpc('register_lead_attachment', { p_token: token, p_path: path, p_file_name: f.name, p_mime: f.type, p_size: f.size });
    if (reg.error) failed++;
  }
  return failed;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (step !== 4) return;
  // Revalida todas as etapas antes do envio.
  for (let i = 1; i <= 3; i++) {
    if (!validate(steps[i - 1], RULES[i])) { goTo(i); validate(steps[i - 1], RULES[i]); return; }
  }
  if (!validate(steps[3], RULES[4])) return;

  const feedback = $('#submit-feedback');
  mount(feedback, '');
  setLoading(btnSubmit, true);
  btnPrev.disabled = true;
  try {
    const d = formToObject(form);
    const svc = services.find((s) => s.slug === d.service);
    const payload = {
      source: 'orcamento',
      full_name: d.full_name,
      email: d.email,
      phone: d.phone,
      company: d.company,
      segment: d.segment,
      service_id: servicesSource === 'db' && svc?.id ? svc.id : null,
      service_name: svc ? svc.title : 'Outro / ainda não sei',
      problem_description: d.problem_description,
      project_goal: d.project_goal,
      desired_features: d.desired_features,
      budget_range: form.querySelector('[name=budget_range]:checked')?.value || '',
      deadline: d.deadline,
      website: form.website.value,
      consent: form.consent.checked
    };
    const sb = requireSupabase();
    const { data, error } = await sb.rpc('submit_lead', { p_data: payload });
    if (error) throw error;

    let failed = 0;
    if (files.length) failed = await uploadAttachments(data.upload_token);
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    track('generate_lead', { form: 'orcamento', service: payload.service_name });
    showSuccess(data.protocol, failed, !!(await getSession()));
  } catch (err) {
    const msg = friendlyError(err);
    mount(feedback, html`<div class="form-alert error" role="alert">${icon('alert-circle')}<div>${msg}</div></div>`);
    toast.error(msg);
  } finally {
    setLoading(btnSubmit, false);
    btnPrev.disabled = false;
  }
});

function showSuccess(protocol, failedUploads, loggedIn) {
  form.hidden = true;
  $('#stepper').hidden = true;
  const wa = whatsappLink(CONFIG.company.whatsapp, `Olá! Enviei uma solicitação de orçamento pelo site. Protocolo: ${protocol}`);
  const box = $('#quote-success');
  box.hidden = false;
  mount(box, html`
    <div class="success-panel" role="status">
      <div class="success-icon">${icon('check')}</div>
      <h2>Solicitação enviada com sucesso!</h2>
      <p class="muted">Guarde o número de protocolo abaixo. Com ele e o seu e-mail você acompanha o andamento a qualquer momento.</p>
      <div class="protocol-box"><span id="protocol-value">${protocol}</span>
        <button type="button" class="btn btn-ghost btn-xs" id="copy-protocol" aria-label="Copiar protocolo">${icon('copy')}</button></div>
      ${failedUploads ? html`<div class="form-alert warning">${icon('alert-triangle')}<div>${failedUploads} anexo(s) não puderam ser enviados. Você poderá enviá-los depois pela área do cliente ou por mensagem.</div></div>` : ''}
      <div class="flex flex-wrap" style="justify-content:center">
        <a class="btn btn-primary" href="acompanhar.html?protocolo=${encodeURIComponent(protocol)}">${icon('search')} Acompanhar solicitação</a>
        ${loggedIn
          ? html`<a class="btn btn-ghost" href="cliente.html#solicitacoes">Ver na área do cliente</a>`
          : html`<a class="btn btn-ghost" href="cadastro.html">Criar conta para acompanhar</a>`}
        ${wa ? html`<a class="btn btn-whatsapp" href="${wa}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')} Avisar pelo WhatsApp</a>` : ''}
      </div>
    </div>`);
  $('#copy-protocol').addEventListener('click', () => copyText(protocol));
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast.success(`Protocolo ${protocol} gerado.`);
}

/* ---------------- Inicialização ---------------- */
if (!supabase) {
  mount($('#submit-feedback'), html`<div class="form-alert warning">${icon('alert-triangle')}<div>O envio de solicitações será ativado assim que a plataforma for conectada ao Supabase.</div></div>`);
}
await loadServices();
prefill();
setFieldError(form.full_name, '');
