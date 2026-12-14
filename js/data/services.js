/**
 * Catálogo inicial de serviços da CaioSystem.
 *
 * - É a fonte do arquivo database/seed.sql (gerado por tools/generate-seed.mjs).
 * - Também é usado como conteúdo de reserva quando o Supabase ainda não foi
 *   configurado ou está indisponível. Depois de publicado, o catálogo oficial
 *   passa a ser gerenciado no painel administrativo (tabela public.services).
 */
export const SERVICES = [
  {
    slug: 'sistemas-personalizados',
    title: 'Sistemas personalizados',
    category: 'Desenvolvimento',
    icon: 'code',
    short_description: 'Software sob medida, desenhado a partir da rotina real da sua empresa — sem adaptar o seu negócio a um sistema genérico.',
    description: 'Desenvolvemos sistemas web feitos especificamente para o fluxo de trabalho da sua empresa. Começamos entendendo os processos, as pessoas envolvidas e os gargalos atuais. A partir disso, projetamos telas, regras de negócio, permissões e relatórios que se encaixam na sua operação, com arquitetura preparada para crescer junto com o negócio.',
    problems: [
      'Processos controlados em planilhas soltas, sujeitos a erro e retrabalho',
      'Sistemas de prateleira que obrigam a equipe a criar “gambiarras”',
      'Falta de informação confiável e centralizada para tomar decisões',
      'Dependência de pessoas específicas para executar tarefas críticas'
    ],
    benefits: [
      'Ferramenta alinhada exatamente ao seu processo',
      'Dados centralizados, seguros e com controle de acesso',
      'Redução de retrabalho e de erros operacionais',
      'Evolução contínua sem pagar por recursos que você não usa'
    ],
    audience: 'Empresas de qualquer porte com processos próprios que não são bem atendidos por softwares prontos.',
    technologies: ['HTML5', 'CSS3', 'JavaScript', 'PostgreSQL', 'Supabase', 'APIs REST'],
    sort_order: 1
  },
  {
    slug: 'sistemas-erp',
    title: 'Sistemas ERP',
    category: 'Gestão empresarial',
    icon: 'layers',
    short_description: 'Gestão integrada de estoque, vendas, compras, financeiro e operação em uma única plataforma.',
    description: 'Criamos ERPs sob medida ou módulos complementares que integram as áreas da empresa: cadastro de produtos e clientes, estoque, compras, vendas, financeiro, faturamento e indicadores. O objetivo é eliminar a digitação duplicada entre setores e dar uma visão única e confiável da operação.',
    problems: [
      'Informações divergentes entre vendas, estoque e financeiro',
      'Fechamentos mensais lentos e dependentes de conferência manual',
      'Falta de visibilidade sobre margem, custo e fluxo de caixa',
      'ERP atual caro, engessado ou difícil de adaptar'
    ],
    benefits: [
      'Integração entre setores com uma única fonte de verdade',
      'Relatórios gerenciais em tempo real',
      'Controle de permissões por função e auditoria de alterações',
      'Módulos implantados por etapas, reduzindo riscos'
    ],
    audience: 'Pequenas, médias e grandes empresas que precisam integrar setores e ganhar controle gerencial.',
    technologies: ['PostgreSQL', 'Supabase', 'JavaScript', 'APIs REST', 'Relatórios e dashboards'],
    sort_order: 2
  },
  {
    slug: 'sistemas-crm',
    title: 'Sistemas CRM',
    category: 'Gestão comercial',
    icon: 'users',
    short_description: 'Organize leads, funil de vendas, propostas e relacionamento com clientes em um só lugar.',
    description: 'Desenvolvemos CRMs adaptados ao seu processo comercial: captação de leads, qualificação, funil de vendas, histórico de contatos, propostas, tarefas de follow-up e indicadores de conversão. Integramos o CRM aos canais que sua equipe já usa, como formulários do site, e-mail e WhatsApp.',
    problems: [
      'Leads esquecidos ou sem retorno no tempo certo',
      'Histórico de negociação espalhado em conversas e planilhas',
      'Dificuldade para prever vendas e medir conversão',
      'Equipe comercial sem rotina padronizada de acompanhamento'
    ],
    benefits: [
      'Funil de vendas visível e mensurável',
      'Histórico completo de cada cliente e oportunidade',
      'Alertas e tarefas de follow-up',
      'Indicadores de conversão por etapa, canal e vendedor'
    ],
    audience: 'Empresas com equipe comercial, vendas consultivas ou alto volume de contatos.',
    technologies: ['PostgreSQL', 'Supabase', 'JavaScript', 'Integração com WhatsApp e e-mail'],
    sort_order: 3
  },
  {
    slug: 'sites-institucionais',
    title: 'Sites institucionais',
    category: 'Presença digital',
    icon: 'globe',
    short_description: 'Sites rápidos, responsivos e otimizados para buscadores, que apresentam sua empresa com credibilidade.',
    description: 'Criamos sites institucionais com design profissional, conteúdo estruturado e foco em conversão: páginas de serviços, formulários integrados, botões de WhatsApp, SEO técnico, boa performance em celulares e painel para atualização de conteúdo quando necessário.',
    problems: [
      'Site desatualizado, lento ou que não funciona bem no celular',
      'Empresa difícil de encontrar no Google',
      'Visitantes que não entram em contato',
      'Imagem digital que não transmite a qualidade real da empresa'
    ],
    benefits: [
      'Layout responsivo e carregamento rápido',
      'Estrutura de SEO técnico desde o início',
      'Formulários e chamadas para ação integrados ao atendimento',
      'Identidade visual consistente com a marca'
    ],
    audience: 'Empresas e profissionais que querem fortalecer a presença digital e gerar contatos qualificados.',
    technologies: ['HTML5', 'CSS3', 'JavaScript', 'SEO técnico', 'Google Analytics'],
    sort_order: 4
  },
  {
    slug: 'aplicativos',
    title: 'Desenvolvimento de aplicativos',
    category: 'Mobile',
    icon: 'smartphone',
    short_description: 'Aplicativos para clientes, equipes de campo e operações internas, com foco em usabilidade.',
    description: 'Desenvolvemos aplicativos e aplicações web progressivas (PWA) para atender clientes, equipes externas e processos internos: agendamentos, checklists, pedidos, acompanhamento de serviços, notificações e área do cliente. Avaliamos com você o formato mais adequado — app nativo, híbrido ou PWA — considerando custo, prazo e público.',
    problems: [
      'Equipes de campo trabalhando com papel ou mensagens soltas',
      'Clientes sem um canal próprio e prático para interagir com a empresa',
      'Informações que chegam atrasadas ao escritório',
      'Processos móveis sem controle ou rastreabilidade'
    ],
    benefits: [
      'Informação registrada na hora, de qualquer lugar',
      'Experiência simples para o usuário final',
      'Notificações e comunicação direta com o cliente',
      'Integração com o sistema de gestão da empresa'
    ],
    audience: 'Empresas com equipes externas, serviços recorrentes ou que desejam um canal digital próprio com o cliente.',
    technologies: ['PWA', 'JavaScript', 'Supabase', 'APIs REST', 'Notificações'],
    sort_order: 5
  },
  {
    slug: 'automacao-de-processos',
    title: 'Automação de processos',
    category: 'Eficiência operacional',
    icon: 'zap',
    short_description: 'Elimine tarefas repetitivas com fluxos automáticos entre sistemas, planilhas, e-mails e mensagens.',
    description: 'Mapeamos as tarefas manuais e repetitivas da sua operação e criamos automações: geração de documentos, envio de e-mails e mensagens, sincronização entre sistemas, importação de planilhas, rotinas agendadas e alertas. O resultado é uma equipe focada no que exige análise e relacionamento.',
    problems: [
      'Horas gastas copiando dados de um sistema para outro',
      'Erros de digitação em tarefas repetitivas',
      'Prazos perdidos por falta de lembretes e alertas',
      'Processos que dependem de alguém “lembrar” de executar'
    ],
    benefits: [
      'Economia de tempo da equipe',
      'Padronização e menos erros',
      'Execução no horário certo, todos os dias',
      'Rastreabilidade de cada execução'
    ],
    audience: 'Empresas com rotinas administrativas, financeiras ou comerciais repetitivas.',
    technologies: ['Edge Functions', 'APIs REST', 'Webhooks', 'Rotinas agendadas', 'PostgreSQL'],
    sort_order: 6
  },
  {
    slug: 'inteligencia-artificial',
    title: 'Inteligência artificial aplicada',
    category: 'Inovação',
    icon: 'cpu',
    short_description: 'Use IA de forma prática: atendimento, análise de documentos, classificação de dados e apoio à decisão.',
    description: 'Aplicamos inteligência artificial a problemas concretos do negócio: assistentes de atendimento, leitura e extração de dados de documentos, classificação de solicitações, resumos automáticos e análises. Cada solução é avaliada quanto à viabilidade, custo de operação, privacidade dos dados e necessidade de revisão humana.',
    problems: [
      'Alto volume de mensagens e solicitações para triagem manual',
      'Documentos que precisam ser lidos e digitados manualmente',
      'Dados disponíveis, mas pouco aproveitados',
      'Dúvida sobre como aplicar IA com segurança e retorno real'
    ],
    benefits: [
      'Triagem e respostas mais rápidas',
      'Extração automática de informações',
      'Uso responsável, com supervisão humana quando necessário',
      'Projetos-piloto para validar resultado antes de escalar'
    ],
    audience: 'Empresas que querem ganhar produtividade com IA de forma segura e mensurável.',
    technologies: ['APIs de modelos de linguagem', 'Edge Functions', 'PostgreSQL', 'Automação de fluxos'],
    sort_order: 7
  },
  {
    slug: 'integracao-de-sistemas',
    title: 'Integração de sistemas e APIs',
    category: 'Integrações',
    icon: 'plug',
    short_description: 'Conecte ERP, CRM, e-commerce, meios de pagamento, ferramentas internas e serviços externos.',
    description: 'Integramos sistemas que hoje não conversam entre si: plataformas de venda, ERPs, CRMs, gateways de pagamento, serviços de mensagens, emissores fiscais e APIs de parceiros. Desenvolvemos também APIs próprias para que seus sistemas sejam consumidos com segurança por terceiros.',
    problems: [
      'Mesma informação digitada em vários sistemas',
      'Dados desencontrados entre plataformas',
      'Falhas silenciosas em integrações antigas',
      'Dificuldade para conectar parceiros e fornecedores'
    ],
    benefits: [
      'Dados sincronizados automaticamente',
      'Monitoramento e registro de falhas',
      'Autenticação e controle de acesso nas APIs',
      'Base preparada para novas integrações'
    ],
    audience: 'Empresas que utilizam múltiplos sistemas e precisam que eles trabalhem juntos.',
    technologies: ['APIs REST', 'Webhooks', 'JSON', 'Edge Functions', 'PostgreSQL'],
    sort_order: 8
  },
  {
    slug: 'plataformas-saas',
    title: 'Plataformas SaaS',
    category: 'Produtos digitais',
    icon: 'cloud',
    short_description: 'Transforme uma ideia ou um processo interno em um produto digital por assinatura.',
    description: 'Apoiamos a criação de plataformas SaaS do planejamento ao lançamento: definição do escopo mínimo (MVP), arquitetura multiempresa, autenticação, planos e permissões, painel administrativo, métricas de uso e preparação para escalar com segurança.',
    problems: [
      'Ideia de produto sem estrutura técnica para sair do papel',
      'MVP construído sem pensar em segurança e escala',
      'Dificuldade em separar dados de diferentes clientes',
      'Falta de painel para gerir assinantes e uso'
    ],
    benefits: [
      'MVP enxuto para validar o mercado',
      'Arquitetura multiempresa com isolamento de dados',
      'Autenticação e permissões robustas',
      'Base técnica pronta para evoluir por versões'
    ],
    audience: 'Empreendedores e empresas que desejam lançar um produto digital recorrente.',
    technologies: ['Supabase', 'PostgreSQL (RLS)', 'JavaScript', 'Edge Functions', 'Storage'],
    sort_order: 9
  },
  {
    slug: 'consultoria-tecnologica',
    title: 'Consultoria tecnológica',
    category: 'Estratégia',
    icon: 'lightbulb',
    short_description: 'Diagnóstico da sua operação e um plano claro de tecnologia, com prioridades e investimento estimado.',
    description: 'Realizamos diagnóstico dos processos e sistemas da empresa, identificamos gargalos e oportunidades, e entregamos um plano de ação priorizado: o que automatizar, o que integrar, o que substituir e o que desenvolver — com estimativas de esforço e riscos.',
    problems: [
      'Investimentos em tecnologia sem retorno claro',
      'Muitas ferramentas e pouca integração',
      'Dúvida entre comprar um sistema pronto ou desenvolver',
      'Falta de visão técnica para decidir com segurança'
    ],
    benefits: [
      'Decisões de tecnologia baseadas em diagnóstico',
      'Prioridades definidas por impacto no negócio',
      'Redução de gastos com ferramentas desnecessárias',
      'Roteiro de evolução com etapas claras'
    ],
    audience: 'Gestores e empresários que precisam de direção técnica antes de investir.',
    technologies: ['Mapeamento de processos', 'Análise de sistemas', 'Arquitetura de software'],
    sort_order: 10
  },
  {
    slug: 'manutencao-e-suporte',
    title: 'Manutenção e suporte técnico',
    category: 'Suporte',
    icon: 'wrench',
    short_description: 'Correções, melhorias contínuas, monitoramento e suporte para manter seus sistemas funcionando bem.',
    description: 'Oferecemos acompanhamento contínuo dos sistemas: correção de falhas, pequenas melhorias, atualizações de segurança, monitoramento, backups e atendimento às dúvidas da equipe. O suporte pode ser contratado para sistemas desenvolvidos pela CaioSystem ou por terceiros, após avaliação técnica.',
    problems: [
      'Sistema parado sem ninguém para resolver',
      'Falhas recorrentes que ninguém corrige definitivamente',
      'Dependências e bibliotecas desatualizadas',
      'Ausência de rotina de backup e monitoramento'
    ],
    benefits: [
      'Atendimento com prioridade definida em contrato',
      'Prevenção de falhas com monitoramento',
      'Atualizações de segurança regulares',
      'Histórico de chamados e melhorias'
    ],
    audience: 'Empresas que dependem de sistemas no dia a dia e precisam de continuidade.',
    technologies: ['Monitoramento', 'Backups', 'PostgreSQL', 'JavaScript'],
    sort_order: 11
  },
  {
    slug: 'modernizacao-de-sistemas',
    title: 'Modernização de sistemas',
    category: 'Evolução tecnológica',
    icon: 'refresh',
    short_description: 'Atualize sistemas antigos para a web, com mais segurança e desempenho, sem perder o histórico.',
    description: 'Modernizamos sistemas legados — desktop, planilhas complexas ou aplicações web antigas — migrando dados, regras de negócio e telas para uma plataforma web atual, segura e acessível de qualquer lugar. A migração é planejada em etapas para não interromper a operação.',
    problems: [
      'Sistema antigo que só funciona em um computador específico',
      'Tecnologia sem suporte e com riscos de segurança',
      'Lentidão e dificuldade de manutenção',
      'Medo de perder dados históricos em uma troca de sistema'
    ],
    benefits: [
      'Acesso via navegador, de qualquer lugar',
      'Migração de dados planejada e validada',
      'Mais segurança e desempenho',
      'Transição gradual, sem parar a empresa'
    ],
    audience: 'Empresas com sistemas legados críticos que precisam evoluir com segurança.',
    technologies: ['PostgreSQL', 'Supabase', 'JavaScript', 'Migração de dados', 'APIs REST'],
    sort_order: 12
  }
];

/** Mapa slug → serviço, útil para links diretos. */
export const SERVICES_BY_SLUG = Object.fromEntries(SERVICES.map((s) => [s.slug, s]));
