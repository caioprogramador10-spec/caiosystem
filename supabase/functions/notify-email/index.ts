/**
 * notify-email — e-mails transacionais disparados por Database Webhooks do Supabase.
 *
 * Configure webhooks (Database → Webhooks) apontando para esta função, com o header
 *   x-webhook-secret: <WEBHOOK_SECRET>
 * para os eventos:
 *   - leads            INSERT  → aviso à equipe + confirmação com protocolo ao solicitante
 *   - proposals        UPDATE  → proposta enviada (cliente) / respondida (equipe)
 *   - project_updates  INSERT  → nova atualização de projeto (cliente; ignora internas)
 *   - messages         INSERT  → nova mensagem (equipe ↔ cliente)
 *
 * Segredos: WEBHOOK_SECRET, RESEND_API_KEY, EMAIL_FROM, ADMIN_EMAIL, SITE_URL.
 * SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem no ambiente das Edge Functions
 * (a chave service_role fica SOMENTE no servidor).
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { escapeHtml as e, layout, button, sendEmail } from '../_shared/email.ts';

type Payload = {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  schema: string;
  record: Record<string, any> | null;
  old_record: Record<string, any> | null;
};

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const SITE = (Deno.env.get('SITE_URL') ?? '').replace(/\/$/, '');
const ADMIN_EMAIL = Deno.env.get('ADMIN_EMAIL') ?? '';
const link = (path: string) => (SITE ? `${SITE}/${path}` : '');

/** Comparação em tempo constante para o segredo do webhook. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function clientEmail(clientId: string) {
  const { data } = await admin.from('clients').select('name, email').eq('id', clientId).maybeSingle();
  return data;
}

async function onLeadInsert(lead: Record<string, any>) {
  const jobs: Promise<unknown>[] = [];
  const what = lead.service_name || lead.subject || 'Contato pelo site';
  if (ADMIN_EMAIL) {
    jobs.push(sendEmail(ADMIN_EMAIL, `Nova solicitação ${lead.protocol} — ${what}`, layout('Nova solicitação recebida', `
      <p><strong>Protocolo:</strong> ${e(lead.protocol)}</p>
      <p><strong>Nome:</strong> ${e(lead.full_name)}<br><strong>E-mail:</strong> ${e(lead.email)}<br>
      <strong>Telefone:</strong> ${e(lead.phone || '—')}<br><strong>Empresa:</strong> ${e(lead.company || '—')}</p>
      <p><strong>Serviço/assunto:</strong> ${e(what)}<br><strong>Orçamento:</strong> ${e(lead.budget_range || '—')}<br><strong>Prazo:</strong> ${e(lead.deadline || '—')}</p>
      <p style="white-space:pre-wrap">${e(lead.problem_description)}</p>
      ${SITE ? button(link('pages/admin.html#leads/' + lead.id), 'Abrir no painel') : ''}`), lead.email));
  }
  jobs.push(sendEmail(lead.email, `Recebemos sua solicitação — protocolo ${lead.protocol}`, layout('Recebemos sua solicitação', `
    <p>Olá, ${e(String(lead.full_name).split(' ')[0])}!</p>
    <p>Sua solicitação foi registrada com o protocolo <strong>${e(lead.protocol)}</strong>. Nossa equipe vai analisá-la e retornar pelo contato informado.</p>
    ${SITE ? button(link('pages/acompanhar.html?protocolo=' + encodeURIComponent(lead.protocol)), 'Acompanhar solicitação') : ''}
    <p style="font-size:13px;color:#8b93b8">Se você não fez esta solicitação, ignore este e-mail.</p>`)));
  await Promise.all(jobs);
}

async function onProposalUpdate(p: Record<string, any>, old: Record<string, any>) {
  if (p.status === old?.status) return;
  if (p.status === 'sent') {
    const c = await clientEmail(p.client_id);
    if (!c) return;
    await sendEmail(c.email, `Nova proposta ${p.number} — ${p.title}`, layout('Você recebeu uma proposta', `
      <p>Olá, ${e(String(c.name).split(' ')[0])}!</p>
      <p>A proposta <strong>${e(p.number)} — ${e(p.title)}</strong> está disponível na sua área do cliente.
      ${p.valid_until ? `Ela é válida até ${e(new Date(p.valid_until + 'T12:00:00').toLocaleDateString('pt-BR'))}.` : ''}</p>
      <p>Você pode aprovar, recusar ou solicitar ajustes diretamente pelo portal.</p>
      ${SITE ? button(link('pages/cliente.html#propostas/' + p.id), 'Ver proposta') : ''}`));
  } else if (['approved', 'rejected', 'changes_requested'].includes(p.status) && ADMIN_EMAIL) {
    const label = { approved: 'aprovada', rejected: 'recusada', changes_requested: 'com pedido de ajustes' }[p.status as string];
    await sendEmail(ADMIN_EMAIL, `Proposta ${p.number} ${label}`, layout(`Proposta ${label}`, `
      <p>A proposta <strong>${e(p.number)} — ${e(p.title)}</strong> foi ${e(label)} pelo cliente.</p>
      ${p.client_response_note ? `<p style="white-space:pre-wrap"><strong>Comentário:</strong> ${e(p.client_response_note)}</p>` : ''}
      ${SITE ? button(link('pages/admin.html#propostas/' + p.id), 'Abrir no painel') : ''}`));
  }
}

async function onProjectUpdate(u: Record<string, any>) {
  if (u.is_internal) return;
  const { data: project } = await admin.from('projects').select('id, name, client_id').eq('id', u.project_id).maybeSingle();
  if (!project) return;
  const c = await clientEmail(project.client_id);
  if (!c) return;
  await sendEmail(c.email, `Atualização no projeto ${project.name}`, layout('Seu projeto foi atualizado', `
    <p><strong>${e(u.title)}</strong></p><p style="white-space:pre-wrap">${e(u.content)}</p>
    ${SITE ? button(link('pages/cliente.html#projetos/' + project.id), 'Ver projeto') : ''}`));
}

async function onMessage(m: Record<string, any>) {
  if (m.from_staff) {
    const c = await clientEmail(m.client_id);
    if (!c) return;
    await sendEmail(c.email, 'Nova mensagem da equipe CaioSystem', layout('Você tem uma nova mensagem', `
      <p>A equipe da CaioSystem enviou uma mensagem para você.</p>
      ${SITE ? button(link('pages/cliente.html#mensagens'), 'Ler mensagem') : ''}`));
  } else if (ADMIN_EMAIL) {
    const c = await clientEmail(m.client_id);
    await sendEmail(ADMIN_EMAIL, `Nova mensagem de ${c?.name ?? 'cliente'}`, layout('Nova mensagem de cliente', `
      <p><strong>${e(c?.name ?? 'Cliente')}</strong> enviou uma mensagem:</p><p style="white-space:pre-wrap">${e(String(m.body).slice(0, 1000))}</p>
      ${SITE ? button(link('pages/admin.html#mensagens/' + m.client_id), 'Responder') : ''}`));
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const secret = Deno.env.get('WEBHOOK_SECRET') ?? '';
  if (!secret || !safeEqual(req.headers.get('x-webhook-secret') ?? '', secret)) {
    return new Response('Unauthorized', { status: 401 });
  }
  let payload: Payload;
  try { payload = await req.json(); } catch { return new Response('Bad request', { status: 400 }); }
  if (payload.schema !== 'public' || !payload.record) return Response.json({ ignored: true });

  try {
    const r = payload.record;
    if (payload.table === 'leads' && payload.type === 'INSERT') await onLeadInsert(r);
    else if (payload.table === 'proposals' && payload.type === 'UPDATE') await onProposalUpdate(r, payload.old_record ?? {});
    else if (payload.table === 'project_updates' && payload.type === 'INSERT') await onProjectUpdate(r);
    else if (payload.table === 'messages' && payload.type === 'INSERT') await onMessage(r);
    else return Response.json({ ignored: true });
    return Response.json({ ok: true });
  } catch (err) {
    console.error('notify-email:', err);
    return Response.json({ ok: false, error: String((err as Error).message ?? err) }, { status: 500 });
  }
});
