/** Página de contato: canais configurados + formulário enviado ao Supabase. */
import { initLayout, track } from '../core/layout.js';
import { html, mount, $, formToObject, safeUrl } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading } from '../core/ui.js';
import { validate, validators as v, liveClear } from '../core/validation.js';
import { maskPhone, whatsappLink } from '../core/format.js';
import { requireSupabase, friendlyError } from '../core/supabase.js';
import { CONFIG } from '../config.js';

initLayout();

/* Canais de atendimento (somente os configurados em js/config.js) */
const c = CONFIG.company;
const wa = whatsappLink(c.whatsapp, CONFIG.whatsappMessage);
const socials = Object.entries(c.socials || {}).filter(([, u]) => safeUrl(u));
const names = { instagram: 'Instagram', linkedin: 'LinkedIn', github: 'GitHub', facebook: 'Facebook', youtube: 'YouTube' };
mount($('#channels'), html`
  ${wa ? html`<a class="channel" href="${wa}" target="_blank" rel="noopener noreferrer"><span class="icon-badge">${icon('whatsapp')}</span><div><strong>WhatsApp</strong><span>${c.phoneDisplay || 'Iniciar conversa'}</span></div></a>` : ''}
  ${c.email ? html`<a class="channel" href="mailto:${c.email}"><span class="icon-badge">${icon('mail')}</span><div><strong>E-mail</strong><span>${c.email}</span></div></a>` : ''}
  ${c.businessHours ? html`<div class="channel"><span class="icon-badge warm">${icon('clock')}</span><div><strong>Horário de atendimento</strong><span>${c.businessHours}</span></div></div>` : ''}
  ${c.address ? (safeUrl(c.mapsUrl)
    ? html`<a class="channel" href="${safeUrl(c.mapsUrl)}" target="_blank" rel="noopener noreferrer"><span class="icon-badge warm">${icon('map-pin')}</span><div><strong>Localização</strong><span>${c.address}</span></div></a>`
    : html`<div class="channel"><span class="icon-badge warm">${icon('map-pin')}</span><div><strong>Localização</strong><span>${c.address}</span></div></div>`) : ''}
  ${socials.map(([k, u]) => html`<a class="channel" href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer"><span class="icon-badge">${icon(k)}</span><div><strong>${names[k] || k}</strong><span>Acompanhe a CaioSystem</span></div></a>`)}
  <a class="channel" href="acompanhar.html"><span class="icon-badge">${icon('search')}</span><div><strong>Já enviou uma solicitação?</strong><span>Acompanhe pelo número de protocolo</span></div></a>
`);

/* Formulário */
const form = $('#contact-form');
const feedback = $('#contact-feedback');
liveClear(form);
form.phone.addEventListener('input', (e) => { e.target.value = maskPhone(e.target.value); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  mount(feedback, '');
  const ok = validate(form, {
    full_name: [v.required, v.min(3), v.fullName],
    email: [v.required, v.email],
    phone: [v.phone],
    subject: [v.required, v.min(3)],
    problem_description: [v.required, v.min(10)],
    consent: [v.checked]
  });
  if (!ok) return;

  const btn = form.querySelector('[type=submit]');
  setLoading(btn, true);
  try {
    const data = formToObject(form);
    const sb = requireSupabase();
    const { data: result, error } = await sb.rpc('submit_lead', {
      p_data: { ...data, source: 'contato', consent: form.consent.checked }
    });
    if (error) throw error;
    track('generate_lead', { form: 'contato' });
    form.reset();
    mount(feedback, html`<div class="form-alert success mb-2">${icon('check-circle')}<div><strong>Mensagem enviada!</strong><br>Seu protocolo é <strong>${result.protocol}</strong>. Responderemos pelo e-mail informado.</div></div>`);
    feedback.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast.success('Mensagem enviada com sucesso.');
  } catch (err) {
    const msg = friendlyError(err);
    mount(feedback, html`<div class="form-alert error mb-2" role="alert">${icon('alert-circle')}<div>${msg}</div></div>`);
    toast.error(msg);
  } finally {
    setLoading(btn, false);
  }
});
