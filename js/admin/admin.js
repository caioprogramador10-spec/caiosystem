/**
 * PAINEL ADMINISTRATIVO — ponto de entrada.
 * Acesso: perfis "admin" e "staff". Gestão de usuários: somente "admin".
 */
import { supabase } from '../core/supabase.js';
import { guard } from '../core/auth.js';
import { renderShell, createRouter, initNotifications, setNavCount, renderNotConfigured } from '../core/app-shell.js';
import { db } from '../core/data.js';
import { ctx } from './context.js';
import { viewDashboard } from './dashboard.js';
import { viewLeads } from './leads.js';
import { viewClients } from './clients.js';
import { viewProposals } from './proposals.js';
import { viewProjects } from './projects.js';
import { viewMessages, subscribeAdminMessages } from './messages.js';
import { viewServices } from './services.js';
import { viewPortfolio, viewTestimonials } from './portfolio.js';
import { viewUsers, viewLogs } from './users.js';

if (!supabase) renderNotConfigured();
else start();

async function start() {
  const session = await guard(['admin', 'staff']);
  if (!session) return;
  ctx.profile = session.profile;

  const nav = [
    { group: 'Visão geral' },
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { group: 'Comercial' },
    { id: 'leads', label: 'Leads e solicitações', icon: 'target' },
    { id: 'clientes', label: 'Clientes', icon: 'users' },
    { id: 'propostas', label: 'Propostas', icon: 'file-text' },
    { group: 'Operação' },
    { id: 'projetos', label: 'Projetos', icon: 'briefcase' },
    { id: 'mensagens', label: 'Mensagens', icon: 'message' },
    { group: 'Conteúdo do site' },
    { id: 'servicos', label: 'Serviços', icon: 'layers' },
    { id: 'portfolio', label: 'Portfólio', icon: 'image' },
    { id: 'depoimentos', label: 'Depoimentos', icon: 'quote' },
    { group: 'Administração' },
    ...(ctx.isAdmin ? [{ id: 'usuarios', label: 'Usuários e permissões', icon: 'shield' }] : []),
    { id: 'logs', label: 'Logs de atividade', icon: 'history' }
  ];
  renderShell({ profile: ctx.profile, nav, areaLabel: 'Painel administrativo' });

  const routes = {
    dashboard: viewDashboard, leads: viewLeads, clientes: viewClients, propostas: viewProposals,
    projetos: viewProjects, mensagens: viewMessages, servicos: viewServices, portfolio: viewPortfolio,
    depoimentos: viewTestimonials, logs: viewLogs
  };
  if (ctx.isAdmin) routes.usuarios = viewUsers;

  ctx.router = createRouter(routes, {
    fallback: 'dashboard',
    titles: {
      dashboard: 'Dashboard', leads: 'Leads e solicitações', clientes: 'Clientes', propostas: 'Propostas',
      projetos: 'Projetos', mensagens: 'Mensagens', servicos: 'Serviços', portfolio: 'Portfólio',
      depoimentos: 'Depoimentos', usuarios: 'Usuários e permissões', logs: 'Logs de atividade'
    }
  });
  ctx.refreshCounts = refreshCounts;
  ctx.router.render();
  initNotifications(ctx.profile, { onNew: refreshCounts });
  subscribeAdminMessages();
  refreshCounts();
}

async function refreshCounts() {
  try {
    const { count: leads } = await db('leads').select('id', { count: 'exact', head: true }).eq('status', 'new');
    setNavCount('leads', leads || 0);
    const { count: msgs } = await db('messages').select('id', { count: 'exact', head: true }).eq('from_staff', false).is('read_at', null);
    setNavCount('mensagens', msgs || 0);
    const { count: props } = await db('proposals').select('id', { count: 'exact', head: true }).eq('status', 'changes_requested');
    setNavCount('propostas', props || 0);
  } catch { /* contadores são informativos */ }
}
