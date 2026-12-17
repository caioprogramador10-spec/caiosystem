// Envio de e-mail transacional via Resend (https://resend.com).
// Requer os segredos RESEND_API_KEY e EMAIL_FROM. Sem eles, nenhum e-mail é enviado
// (a função registra o motivo e responde "skipped" — nada é simulado).

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ));
}

export function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#050816;font-family:Arial,Helvetica,sans-serif;color:#e7e9f5">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0d1330;border:1px solid #232a52;border-radius:16px;overflow:hidden">
    <tr><td style="padding:22px 28px;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff;font-size:18px;font-weight:bold">CaioSystem</td></tr>
    <tr><td style="padding:28px">
      <h1 style="margin:0 0 16px;font-size:20px;color:#fff">${escapeHtml(title)}</h1>
      ${bodyHtml}
    </td></tr>
    <tr><td style="padding:18px 28px;border-top:1px solid #232a52;font-size:12px;color:#8b93b8">CaioSystem — Tecnologia &amp; Soluções. Transformando desafios em soluções inteligentes.</td></tr>
  </table></td></tr></table></body></html>`;
}

export function button(href: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#ff7a1a;color:#fff;text-decoration:none;font-weight:bold">${escapeHtml(label)}</a></p>`;
}

export async function sendEmail(to: string | string[], subject: string, htmlBody: string, replyTo?: string) {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('EMAIL_FROM');
  if (!apiKey || !from) {
    console.warn('E-mail não enviado: configure RESEND_API_KEY e EMAIL_FROM.');
    return { skipped: true };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html: htmlBody, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Resend respondeu ${res.status}: ${text.slice(0, 300)}`);
  }
  return await res.json();
}
