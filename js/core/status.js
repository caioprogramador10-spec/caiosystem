/** Rótulos e cores dos status (espelham os ENUMs do banco). */
import { html } from './dom.js';

export const LEAD_STATUS = {
  new: ['Recebida', 'blue'],
  in_review: ['Em análise', 'purple'],
  contacted: ['Contato realizado', 'cyan'],
  qualified: ['Qualificada', 'orange'],
  proposal_sent: ['Proposta enviada', 'yellow'],
  won: ['Fechada', 'green'],
  lost: ['Não avançou', 'red'],
  archived: ['Arquivada', 'gray']
};

/** Descrição pública dos status, exibida ao cliente no acompanhamento. */
export const LEAD_STATUS_PUBLIC = {
  new: 'Recebemos sua solicitação. Em breve ela será analisada pela nossa equipe.',
  in_review: 'Nossa equipe está analisando as informações enviadas.',
  contacted: 'Entramos em contato para entender melhor a sua necessidade.',
  qualified: 'Sua solicitação foi qualificada e está em preparação de proposta.',
  proposal_sent: 'Uma proposta comercial foi enviada. Confira na área do cliente ou no seu e-mail.',
  won: 'Projeto aprovado! Obrigado pela confiança.',
  lost: 'Esta solicitação foi encerrada. Fale conosco se quiser retomá-la.',
  archived: 'Esta solicitação foi arquivada.'
};

export const PRIORITY = { low: ['Baixa', 'gray'], medium: ['Média', 'blue'], high: ['Alta', 'orange'] };

export const PROPOSAL_STATUS = {
  draft: ['Rascunho', 'gray'],
  sent: ['Aguardando resposta', 'blue'],
  viewed: ['Visualizada', 'purple'],
  approved: ['Aprovada', 'green'],
  rejected: ['Recusada', 'red'],
  changes_requested: ['Alterações solicitadas', 'orange'],
  expired: ['Expirada', 'gray'],
  cancelled: ['Cancelada', 'gray']
};

export const PROPOSAL_EVENT = {
  created: 'Proposta criada',
  sent: 'Proposta enviada ao cliente',
  viewed: 'Proposta visualizada pelo cliente',
  approved: 'Proposta aprovada pelo cliente',
  rejected: 'Proposta recusada pelo cliente',
  changes_requested: 'Cliente solicitou alterações',
  expired: 'Proposta expirada',
  cancelled: 'Proposta cancelada',
  updated: 'Proposta atualizada'
};

export const PROJECT_STATUS = {
  planning: ['Planejamento', 'purple'],
  in_progress: ['Em desenvolvimento', 'blue'],
  review: ['Em validação', 'orange'],
  paused: ['Pausado', 'yellow'],
  completed: ['Concluído', 'green'],
  cancelled: ['Cancelado', 'gray']
};

export const STAGE_STATUS = { pending: ['Pendente', 'gray'], in_progress: ['Em andamento', 'orange'], done: ['Concluída', 'green'] };
export const TASK_STATUS = { todo: ['A fazer', 'gray'], doing: ['Fazendo', 'orange'], done: ['Feito', 'green'] };
export const INTERACTION_TYPE = { note: 'Observação interna', call: 'Ligação', whatsapp: 'WhatsApp', email: 'E-mail', meeting: 'Reunião' };
export const ROLE = { client: ['Cliente', 'blue'], staff: ['Equipe', 'purple'], admin: ['Administrador', 'orange'] };

export function badge(map, key) {
  const [label, color] = map[key] || [key, 'gray'];
  return html`<span class="badge badge-${color}">${label}</span>`;
}
export const label = (map, key) => (map[key] ? map[key][0] : key);

/** Opções do formulário de orçamento (compartilhadas com o admin). */
export const BUDGET_RANGES = [
  'Até R$ 5 mil',
  'R$ 5 mil a R$ 15 mil',
  'R$ 15 mil a R$ 30 mil',
  'R$ 30 mil a R$ 60 mil',
  'R$ 60 mil a R$ 120 mil',
  'Acima de R$ 120 mil',
  'Ainda não sei / preciso de orientação'
];
export const DEADLINES = [
  'O quanto antes (urgente)',
  'Até 1 mês',
  '1 a 3 meses',
  '3 a 6 meses',
  'Mais de 6 meses',
  'Sem prazo definido'
];
export const SEGMENTS = [
  'Comércio / Varejo', 'Indústria', 'Serviços', 'Saúde', 'Educação', 'Logística e transporte',
  'Construção e imobiliário', 'Financeiro', 'Agronegócio', 'Tecnologia', 'Alimentação', 'Setor público', 'Terceiro setor', 'Outro'
];
