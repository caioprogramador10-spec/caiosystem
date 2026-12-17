/** Dashboard geral: indicadores, financeiro e gráficos. */
import { html, mount } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { skeletonCards, skeletonLines, emptyState } from '../core/ui.js';
import { money, monthLabel, dateTime } from '../core/format.js';
import { LEAD_STATUS, badge, label } from '../core/status.js';
import { rpc, q, db } from '../core/data.js';
import { barChart, hBars } from '../core/charts.js';
import { pageHead } from './context.js';

export async function viewDashboard(view, _p, stale) {
  mount(view, html`<div class="kpi-grid">${skeletonCards(8, 'skeleton-card')}</div>${skeletonLines(5)}`);
  const [s, recent] = await Promise.all([
    rpc('admin_dashboard_stats'),
    q(db('leads').select('id, protocol, full_name, company, service_name, status, created_at, source').order('created_at', { ascending: false }).limit(6))
  ]);
  if (stale()) return;

  const conversion = s.proposals_total ? Math.round((s.proposals_approved / s.proposals_total) * 100) : 0;
  const leadsByMonth = (s.leads_by_month || []).map((m) => ({ label: monthLabel(m.month), value: m.total }));
  const revenueByMonth = (s.revenue_by_month || []).map((m) => ({ label: monthLabel(m.month), value: Number(m.total) }));
  const byStatus = Object.entries(s.leads_by_status || {}).map(([k, val]) => ({ label: label(LEAD_STATUS, k), value: val }));
  const byService = (s.leads_by_service || []).map((x) => ({ label: x.service, value: x.total }));
  const compact = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(Math.round(n)));

  mount(view, html`
    ${pageHead('Visão geral', 'Indicadores comerciais e operacionais da CaioSystem.', html`<a class="btn btn-primary btn-sm" href="#propostas/nova">${icon('plus')} Nova proposta</a>`)}
    <div class="kpi-grid">
      <a class="kpi" href="#clientes"><span class="label">${icon('users')} Total de clientes</span><span class="value">${s.clients_total}</span></a>
      <a class="kpi" href="#leads"><span class="label">${icon('target')} Total de leads</span><span class="value">${s.leads_total}</span></a>
      <a class="kpi accent" href="#leads"><span class="label">${icon('alert-circle')} Solicitações pendentes</span><span class="value">${s.leads_pending}</span><span class="hint">novas ou em análise</span></a>
      <a class="kpi" href="#propostas"><span class="label">${icon('send')} Orçamentos enviados</span><span class="value">${s.proposals_sent}</span><span class="hint">aguardando cliente</span></a>
      <a class="kpi" href="#propostas"><span class="label">${icon('check-circle')} Propostas aprovadas</span><span class="value">${s.proposals_approved}</span><span class="hint">taxa de aprovação ${conversion}%</span></a>
      <a class="kpi" href="#projetos"><span class="label">${icon('activity')} Projetos em andamento</span><span class="value">${s.projects_active}</span></a>
      <a class="kpi" href="#projetos"><span class="label">${icon('briefcase')} Projetos concluídos</span><span class="value">${s.projects_completed}</span></a>
      <div class="kpi"><span class="label">${icon('dollar')} Receita aprovada no mês</span><span class="value">${money(s.revenue_month)}</span></div>
    </div>

    <div class="panel-grid even">
      <div class="panel"><div class="panel-head"><h3>Indicadores financeiros</h3></div><div class="panel-body">
        <dl class="dl">
          <dt>Total aprovado (histórico)</dt><dd><strong>${money(s.revenue_approved)}</strong></dd>
          <dt>Em negociação (pipeline)</dt><dd><strong>${money(s.revenue_pipeline)}</strong></dd>
          <dt>Aprovado no mês</dt><dd><strong>${money(s.revenue_month)}</strong></dd>
          <dt>Ticket médio aprovado</dt><dd><strong>${money(s.proposals_approved ? s.revenue_approved / s.proposals_approved : 0)}</strong></dd>
        </dl>
        <p class="xsmall muted mt-2">Valores calculados a partir das propostas cadastradas na plataforma.</p>
      </div></div>
      <div class="panel"><div class="panel-head"><h3>Receita aprovada (6 meses)</h3></div><div class="panel-body">
        ${barChart(revenueByMonth, { format: compact, gradient: ['#ffa23a', '#ec4899'], ariaLabel: 'Receita aprovada por mês' })}
      </div></div>
    </div>

    <div class="panel-grid even">
      <div class="panel"><div class="panel-head"><h3>Leads por mês</h3></div><div class="panel-body">${barChart(leadsByMonth, { ariaLabel: 'Leads por mês' })}</div></div>
      <div class="panel"><div class="panel-head"><h3>Leads por status</h3></div><div class="panel-body">
        ${byStatus.length ? hBars(byStatus) : html`<p class="muted">Sem dados ainda.</p>`}</div></div>
    </div>

    <div class="panel-grid">
      <div class="panel"><div class="panel-head"><h3>Solicitações recentes</h3><a class="link small" href="#leads">Ver todas</a></div>
        ${recent.length ? html`<div class="list">${recent.map((l) => html`<a class="list-item is-clickable" href="#leads/${l.id}">${icon(l.source === 'contato' ? 'mail' : 'target')}
          <div class="grow"><div class="title">${l.full_name}${l.company ? ` · ${l.company}` : ''}</div><div class="sub">${l.protocol} · ${l.service_name || 'Contato'} · ${dateTime(l.created_at)}</div></div>${badge(LEAD_STATUS, l.status)}</a>`)}</div>`
          : html`<div class="panel-body">${emptyState({ iconName: 'target', title: 'Nenhuma solicitação ainda', text: 'As solicitações enviadas pelo site aparecerão aqui.' })}</div>`}
      </div>
      <div class="panel"><div class="panel-head"><h3>Leads por serviço</h3></div><div class="panel-body">
        ${byService.length ? hBars(byService, { color: 'linear-gradient(90deg,#ff7a1a,#ec4899)' }) : html`<p class="muted">Sem dados ainda.</p>`}</div></div>
    </div>`);
}
