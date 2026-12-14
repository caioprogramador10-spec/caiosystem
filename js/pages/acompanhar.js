/** Acompanhamento público de solicitações (protocolo + e-mail). */
import { initLayout } from '../core/layout.js';
import { html, mount, $, qs } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { setLoading, skeletonLines } from '../core/ui.js';
import { validate, validators as v, liveClear } from '../core/validation.js';
import { dateTime } from '../core/format.js';
import { LEAD_STATUS, LEAD_STATUS_PUBLIC, badge, label } from '../core/status.js';
import { requireSupabase, friendlyError } from '../core/supabase.js';

initLayout();

const form = $('#track-form');
const out = $('#track-result');
liveClear(form);

const pre = qs('protocolo');
if (pre) {
  form.protocol.value = pre.toUpperCase();
  form.email.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const ok = validate(form, {
    protocol: [v.required, (val) => /^CS-\d{4}-\d{6}$/i.test(val.trim()) || 'Formato esperado: CS-AAAA-000000.'],
    email: [v.required, v.email]
  });
  if (!ok) return;
  const btn = form.querySelector('[type=submit]');
  setLoading(btn, true);
  mount(out, skeletonLines(4));
  try {
    const sb = requireSupabase();
    const { data, error } = await sb.rpc('track_lead', { p_protocol: form.protocol.value.trim().toUpperCase(), p_email: form.email.value.trim() });
    if (error) throw error;
    if (!data) {
      mount(out, html`<div class="form-alert warning">${icon('alert-triangle')}<div>Não encontramos uma solicitação com esse protocolo e e-mail. Confira os dados e tente novamente.</div></div>`);
      return;
    }
    const history = data.history || [];
    mount(out, html`
      <div class="status-hero">
        <div><div class="muted small">Protocolo</div><div class="h3">${data.protocol}</div></div>
        ${badge(LEAD_STATUS, data.status)}
      </div>
      <div class="form-alert info mb-3">${icon('info')}<div>${LEAD_STATUS_PUBLIC[data.status] || ''}</div></div>
      <dl class="dl mb-3">
        <dt>Tipo</dt><dd>${data.source === 'contato' ? 'Mensagem de contato' : 'Solicitação de orçamento'}</dd>
        ${data.service_name ? html`<dt>Serviço</dt><dd>${data.service_name}</dd>` : ''}
        <dt>Enviada em</dt><dd>${dateTime(data.created_at)}</dd>
        <dt>Última atualização</dt><dd>${dateTime(data.updated_at)}</dd>
      </dl>
      <h3 class="h3 mb-2" style="font-size:1rem">Histórico</h3>
      <div class="timeline">${history.map((h, i) => html`
        <div class="timeline-item ${i === history.length - 1 ? 'is-current' : ''}">
          <div class="what">${label(LEAD_STATUS, h.status)}</div><div class="when">${dateTime(h.created_at)}</div>
        </div>`)}</div>`);
  } catch (err) {
    mount(out, html`<div class="form-alert error" role="alert">${icon('alert-circle')}<div>${friendlyError(err)}</div></div>`);
  } finally {
    setLoading(btn, false);
  }
});
