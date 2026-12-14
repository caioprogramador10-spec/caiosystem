/** Mensagens com clientes: lista de conversas + chat em tempo real (Supabase Realtime). */
import { html, mount, $ } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, setLoading, skeletonLines, emptyState } from '../core/ui.js';
import { dateTime, relativeTime } from '../core/format.js';
import { friendlyError, supabase } from '../core/supabase.js';
import { q, db, rpc } from '../core/data.js';
import { ctx, pageHead, clientOptions } from './context.js';

let chat = null; // { clientId, box, ids }

/** Assina novas mensagens (RLS garante que só a equipe recebe todas). */
export function subscribeAdminMessages() {
  supabase.channel('admin-messages')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
      const m = payload.new;
      if (chat && m.client_id === chat.clientId && document.body.contains(chat.box)) {
        if (!chat.ids.has(m.id)) appendMessage(m);
        if (!m.from_staff) rpc('mark_messages_read', { p_client_id: m.client_id }).then(() => ctx.refreshCounts?.()).catch(() => null);
      } else if (!m.from_staff) {
        ctx.refreshCounts?.();
        if (location.hash.startsWith('#mensagens')) ctx.router.render();
      }
    })
    .subscribe();
}

function messageHtml(m) {
  return html`<div class="msg ${m.from_staff ? 'mine' : 'theirs'}">${m.body}<time>${m.from_staff ? 'Equipe' : 'Cliente'} · ${dateTime(m.created_at)}</time></div>`;
}
function appendMessage(m) {
  chat.ids.add(m.id);
  chat.box.querySelector('.empty-state')?.remove();
  chat.box.insertAdjacentHTML('beforeend', messageHtml(m).toString());
  chat.box.scrollTop = chat.box.scrollHeight;
}

export async function viewMessages(view, clientId, stale) {
  chat = null;
  mount(view, skeletonLines(8));
  const [recent, clients] = await Promise.all([
    q(db('messages').select('client_id, body, from_staff, read_at, created_at').order('created_at', { ascending: false }).limit(500)),
    clientOptions()
  ]);
  if (stale()) return;

  // Agrupa por cliente: última mensagem + não lidas.
  const threads = new Map();
  for (const m of recent) {
    const t = threads.get(m.client_id) || { last: m, unread: 0 };
    if (!m.from_staff && !m.read_at) t.unread += 1;
    threads.set(m.client_id, t);
  }
  const clientName = (id) => clients.find((c) => c.id === id)?.name || 'Cliente';
  const withoutThread = clients.filter((c) => !threads.has(c.id));

  mount(view, html`
    ${pageHead('Mensagens', 'Conversas com clientes. Novas mensagens chegam em tempo real.')}
    <div class="panel threads ${clientId ? 'has-chat' : ''}">
      <div class="thread-list" role="list">
        <div class="panel-body">
          <label class="sr-only" for="new-thread">Iniciar conversa</label>
          <select class="select input-sm" id="new-thread"><option value="">Iniciar conversa com…</option>${withoutThread.map((c) => html`<option value="${c.id}">${c.name}${c.company ? ` — ${c.company}` : ''}</option>`)}</select>
        </div>
        ${threads.size ? [...threads.entries()].map(([cid, t]) => html`
          <a role="listitem" class="thread-item ${cid === clientId ? 'is-active' : ''}" href="#mensagens/${cid}">
            <span class="flex justify-between"><strong>${clientName(cid)}</strong>${t.unread ? html`<span class="badge badge-orange no-dot">${t.unread}</span>` : ''}</span>
            <span class="cell-sub">${t.last.from_staff ? 'Você: ' : ''}${t.last.body.slice(0, 70)}</span>
            <span class="cell-sub">${relativeTime(t.last.created_at)}</span>
          </a>`) : html`<div class="panel-body muted small">Nenhuma conversa ainda.</div>`}
      </div>
      <div id="chat-area">${clientId ? '' : emptyState({ iconName: 'message', title: 'Selecione uma conversa', text: 'Escolha um cliente à esquerda ou inicie uma nova conversa.' })}</div>
    </div>`);

  $('#new-thread').addEventListener('change', (e) => { if (e.target.value) location.hash = `#mensagens/${e.target.value}`; });
  if (!clientId) return;

  const msgs = await q(db('messages').select('*').eq('client_id', clientId).order('created_at', { ascending: true }).limit(300));
  if (stale()) return;
  mount($('#chat-area'), html`<div class="chat">
    <div class="panel-head"><a class="btn btn-ghost btn-sm chat-back" href="#mensagens" aria-label="Voltar para as conversas">${icon('arrow-left')} Conversas</a><h3>${clientName(clientId)}</h3><a class="link small" href="#clientes/${clientId}">Ver cliente</a></div>
    <div class="chat-messages" id="chat-box" aria-live="polite">${msgs.length ? msgs.map(messageHtml) : emptyState({ iconName: 'message', title: 'Sem mensagens', text: 'Envie a primeira mensagem. O cliente será notificado no portal.' })}</div>
    <form class="chat-form" id="chat-form">
      <label for="chat-input" class="sr-only">Mensagem</label>
      <textarea class="textarea" id="chat-input" name="body" maxlength="4000" placeholder="Escreva sua resposta…" title="Enter envia · Shift+Enter quebra linha" required></textarea>
      <button class="btn btn-primary" type="submit" aria-label="Enviar mensagem">${icon('send')}</button>
    </form></div>`);
  chat = { clientId, box: $('#chat-box'), ids: new Set(msgs.map((m) => m.id)) };
  chat.box.scrollTop = chat.box.scrollHeight;
  if (threads.get(clientId)?.unread) rpc('mark_messages_read', { p_client_id: clientId }).then(() => ctx.refreshCounts?.()).catch(() => null);

  const form = $('#chat-form');
  const input = $('#chat-input');
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = input.value.trim();
    if (!body) return;
    const btn = form.querySelector('[type=submit]');
    setLoading(btn, true);
    try {
      // sender_id e from_staff são definidos pelo banco (trigger), não pelo navegador.
      const m = await q(db('messages').insert({ client_id: clientId, body }).select().single());
      input.value = '';
      if (!chat.ids.has(m.id)) appendMessage(m);
    } catch (err) { toast.error(friendlyError(err)); } finally { setLoading(btn, false); input.focus(); }
  });
}
