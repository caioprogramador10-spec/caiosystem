-- =====================================================================
--  CAIOSYSTEM — TECNOLOGIA & SOLUÇÕES
--  Esquema completo do banco de dados (Supabase / PostgreSQL 15+)
--
--  Como usar:
--    1. Crie um projeto novo no Supabase.
--    2. Abra "SQL Editor" e execute este arquivo inteiro.
--    3. Execute em seguida database/seed.sql (serviços iniciais).
--    4. Promova o primeiro administrador (ver README, seção "Primeiro admin").
--
--  Princípios de segurança:
--    * RLS habilitado em TODAS as tabelas do schema public.
--    * Papéis (client / staff / admin) ficam em public.profiles e só podem
--      ser alterados por um admin (nunca pelo próprio usuário).
--    * Escritas sensíveis de clientes e visitantes passam por funções RPC
--      SECURITY DEFINER que validam os dados no servidor.
--    * Nenhuma regra depende da chave service_role no frontend.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1. TIPOS
-- ---------------------------------------------------------------------
create type public.user_role        as enum ('client', 'staff', 'admin');
create type public.lead_status      as enum ('new', 'in_review', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost', 'archived');
create type public.lead_priority    as enum ('low', 'medium', 'high');
create type public.proposal_status  as enum ('draft', 'sent', 'viewed', 'approved', 'rejected', 'changes_requested', 'expired', 'cancelled');
create type public.project_status   as enum ('planning', 'in_progress', 'review', 'paused', 'completed', 'cancelled');
create type public.stage_status     as enum ('pending', 'in_progress', 'done');
create type public.task_status      as enum ('todo', 'doing', 'done');
create type public.interaction_type as enum ('note', 'call', 'whatsapp', 'email', 'meeting');

-- ---------------------------------------------------------------------
-- 2. FUNÇÃO GENÉRICA updated_at
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. TABELAS
-- ---------------------------------------------------------------------

-- 3.1 Perfis (1:1 com auth.users)
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  phone       text check (char_length(phone) <= 30),
  company     text check (char_length(company) <= 120),
  role        public.user_role not null default 'client',
  is_blocked  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index profiles_email_lower_idx on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role);

-- 3.2 Clientes (empresa/pessoa atendida; pode ou não ter acesso ao portal)
create table public.clients (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid unique references public.profiles (id) on delete set null,
  name        text not null check (char_length(name) between 2 and 120),
  email       text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone       text check (char_length(phone) <= 30),
  company     text check (char_length(company) <= 120),
  document    text check (char_length(document) <= 20),
  segment     text check (char_length(segment) <= 80),
  city        text check (char_length(city) <= 80),
  state       text check (char_length(state) <= 2),
  notes       text check (char_length(notes) <= 5000),
  status      text not null default 'active' check (status in ('active', 'inactive')),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index clients_email_lower_idx on public.clients (lower(email));

-- 3.3 Serviços oferecidos
create table public.services (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title              text not null check (char_length(title) between 3 and 120),
  category           text not null check (char_length(category) between 2 and 60),
  icon               text not null default 'code' check (char_length(icon) <= 40),
  short_description  text not null check (char_length(short_description) between 10 and 300),
  description        text not null check (char_length(description) between 10 and 5000),
  problems           text[] not null default '{}',
  benefits           text[] not null default '{}',
  audience           text not null default '' check (char_length(audience) <= 1000),
  technologies       text[] not null default '{}',
  sort_order         integer not null default 0,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index services_active_idx on public.services (is_active, sort_order);

-- 3.4 Leads / solicitações de orçamento e contatos
create sequence public.lead_protocol_seq;

create table public.leads (
  id                   uuid primary key default gen_random_uuid(),
  protocol             text not null unique,
  source               text not null default 'orcamento' check (source in ('orcamento', 'contato', 'admin')),
  full_name            text not null check (char_length(full_name) between 3 and 120),
  email                text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone                text check (char_length(phone) <= 30),
  company              text check (char_length(company) <= 120),
  segment              text check (char_length(segment) <= 80),
  service_id           uuid references public.services (id) on delete set null,
  service_name         text check (char_length(service_name) <= 120),
  subject              text check (char_length(subject) <= 160),
  problem_description  text not null check (char_length(problem_description) between 10 and 5000),
  project_goal         text check (char_length(project_goal) <= 3000),
  desired_features     text check (char_length(desired_features) <= 5000),
  budget_range         text check (char_length(budget_range) <= 60),
  deadline             text check (char_length(deadline) <= 60),
  status               public.lead_status not null default 'new',
  priority             public.lead_priority not null default 'medium',
  score                smallint check (score between 0 and 100),
  client_id            uuid references public.clients (id) on delete set null,
  profile_id           uuid references public.profiles (id) on delete set null,
  assigned_to          uuid references public.profiles (id) on delete set null,
  upload_token         uuid not null unique default gen_random_uuid(),
  ip_hash              text,
  consent              boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index leads_status_idx      on public.leads (status);
create index leads_created_idx     on public.leads (created_at desc);
create index leads_email_lower_idx on public.leads (lower(email));
create index leads_client_idx      on public.leads (client_id);
create index leads_profile_idx     on public.leads (profile_id);

create table public.lead_status_history (
  id          bigint generated always as identity primary key,
  lead_id     uuid not null references public.leads (id) on delete cascade,
  status      public.lead_status not null,
  changed_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index lead_status_history_lead_idx on public.lead_status_history (lead_id, created_at);

create table public.lead_interactions (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.leads (id) on delete cascade,
  type        public.interaction_type not null default 'note',
  content     text not null check (char_length(content) between 1 and 5000),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index lead_interactions_lead_idx on public.lead_interactions (lead_id, created_at desc);

-- 3.5 Propostas comerciais
create sequence public.proposal_number_seq;

create table public.proposals (
  id                    uuid primary key default gen_random_uuid(),
  number                text not null unique,
  client_id             uuid not null references public.clients (id) on delete restrict,
  lead_id               uuid references public.leads (id) on delete set null,
  title                 text not null check (char_length(title) between 3 and 160),
  summary               text check (char_length(summary) <= 5000),
  scope                 text check (char_length(scope) <= 10000),
  payment_terms         text check (char_length(payment_terms) <= 3000),
  conditions            text check (char_length(conditions) <= 5000),
  delivery_days         integer check (delivery_days > 0 and delivery_days <= 1000),
  valid_until           date,
  subtotal              numeric(12, 2) not null default 0,
  discount              numeric(12, 2) not null default 0 check (discount >= 0),
  total                 numeric(12, 2) not null default 0,
  status                public.proposal_status not null default 'draft',
  sent_at               timestamptz,
  viewed_at             timestamptz,
  responded_at          timestamptz,
  client_response_note  text check (char_length(client_response_note) <= 3000),
  created_by            uuid references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index proposals_client_idx on public.proposals (client_id);
create index proposals_status_idx on public.proposals (status);

create table public.proposal_items (
  id           uuid primary key default gen_random_uuid(),
  proposal_id  uuid not null references public.proposals (id) on delete cascade,
  service_id   uuid references public.services (id) on delete set null,
  description  text not null check (char_length(description) between 2 and 500),
  quantity     numeric(10, 2) not null default 1 check (quantity > 0),
  unit_price   numeric(12, 2) not null default 0 check (unit_price >= 0),
  total        numeric(12, 2) generated always as (round(quantity * unit_price, 2)) stored,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index proposal_items_proposal_idx on public.proposal_items (proposal_id, sort_order);

create table public.proposal_events (
  id           bigint generated always as identity primary key,
  proposal_id  uuid not null references public.proposals (id) on delete cascade,
  action       text not null check (action in ('created', 'sent', 'viewed', 'approved', 'rejected', 'changes_requested', 'expired', 'cancelled', 'updated')),
  note         text check (char_length(note) <= 3000),
  actor_id     uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index proposal_events_proposal_idx on public.proposal_events (proposal_id, created_at);

-- 3.6 Projetos
create table public.projects (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id) on delete restrict,
  proposal_id   uuid references public.proposals (id) on delete set null,
  name          text not null check (char_length(name) between 3 and 160),
  description   text check (char_length(description) <= 5000),
  status        public.project_status not null default 'planning',
  progress      smallint not null default 0 check (progress between 0 and 100),
  start_date    date,
  due_date      date,
  completed_at  timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (due_date is null or start_date is null or due_date >= start_date)
);
create index projects_client_idx on public.projects (client_id);
create index projects_status_idx on public.projects (status);

create table public.project_stages (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  name          text not null check (char_length(name) between 2 and 120),
  description   text check (char_length(description) <= 2000),
  status        public.stage_status not null default 'pending',
  sort_order    integer not null default 0,
  due_date      date,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index project_stages_project_idx on public.project_stages (project_id, sort_order);

create table public.project_tasks (
  id                     uuid primary key default gen_random_uuid(),
  project_id             uuid not null references public.projects (id) on delete cascade,
  stage_id               uuid references public.project_stages (id) on delete set null,
  title                  text not null check (char_length(title) between 2 and 200),
  description            text check (char_length(description) <= 3000),
  status                 public.task_status not null default 'todo',
  due_date               date,
  assigned_to            uuid references public.profiles (id) on delete set null,
  is_visible_to_client   boolean not null default false,
  created_by             uuid references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index project_tasks_project_idx on public.project_tasks (project_id, status);

create table public.project_updates (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  title        text not null check (char_length(title) between 2 and 160),
  content      text not null check (char_length(content) between 1 and 5000),
  is_internal  boolean not null default false,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index project_updates_project_idx on public.project_updates (project_id, created_at desc);

-- 3.7 Mensagens (uma conversa por cliente; opcionalmente ligada a um projeto)
create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id) on delete cascade,
  project_id  uuid references public.projects (id) on delete set null,
  sender_id   uuid references public.profiles (id) on delete set null,
  from_staff  boolean not null default false,
  body        text not null check (char_length(btrim(body)) between 1 and 4000),
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index messages_client_idx on public.messages (client_id, created_at);

-- 3.8 Notificações internas
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null check (char_length(type) <= 40),
  title       text not null check (char_length(title) <= 160),
  body        text check (char_length(body) <= 1000),
  link        text check (char_length(link) <= 300),
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, read_at, created_at desc);

-- 3.9 Portfólio
create table public.portfolio (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title            text not null check (char_length(title) between 3 and 160),
  category         text not null check (char_length(category) between 2 and 60),
  summary          text not null check (char_length(summary) between 10 and 400),
  description      text check (char_length(description) <= 8000),
  problem          text check (char_length(problem) <= 3000),
  solution         text check (char_length(solution) <= 3000),
  result           text check (char_length(result) <= 3000),
  result_verified  boolean not null default false,
  technologies     text[] not null default '{}',
  cover_url        text check (char_length(cover_url) <= 500),
  cover_path       text check (char_length(cover_path) <= 300),
  client_name      text check (char_length(client_name) <= 120),
  project_url      text check (project_url is null or project_url ~* '^https?://'),
  is_published     boolean not null default false,
  is_featured      boolean not null default false,
  sort_order       integer not null default 0,
  published_at     timestamptz,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index portfolio_published_idx on public.portfolio (is_published, is_featured, sort_order);

create table public.portfolio_images (
  id            uuid primary key default gen_random_uuid(),
  portfolio_id  uuid not null references public.portfolio (id) on delete cascade,
  image_url     text not null check (char_length(image_url) <= 500),
  storage_path  text check (char_length(storage_path) <= 300),
  caption       text check (char_length(caption) <= 200),
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);
create index portfolio_images_parent_idx on public.portfolio_images (portfolio_id, sort_order);

-- 3.10 Depoimentos (somente avaliações reais, publicadas com consentimento)
create table public.testimonials (
  id            uuid primary key default gen_random_uuid(),
  author_name   text not null check (char_length(author_name) between 2 and 120),
  author_role   text check (char_length(author_role) <= 120),
  company       text check (char_length(company) <= 120),
  content       text not null check (char_length(content) between 10 and 1500),
  rating        smallint check (rating between 1 and 5),
  client_id     uuid references public.clients (id) on delete set null,
  consent       boolean not null default false,
  is_published  boolean not null default false,
  created_at    timestamptz not null default now(),
  check (not is_published or consent)
);

-- 3.11 Anexos (metadados; o arquivo fica no Supabase Storage)
create table public.attachments (
  id                 uuid primary key default gen_random_uuid(),
  bucket             text not null check (bucket in ('lead-attachments', 'project-files')),
  path               text not null check (char_length(path) <= 400),
  file_name          text not null check (char_length(file_name) between 1 and 200),
  mime_type          text check (char_length(mime_type) <= 120),
  size_bytes         bigint check (size_bytes between 0 and 52428800),
  lead_id            uuid references public.leads (id) on delete cascade,
  client_id          uuid references public.clients (id) on delete cascade,
  project_id         uuid references public.projects (id) on delete cascade,
  proposal_id        uuid references public.proposals (id) on delete cascade,
  visible_to_client  boolean not null default true,
  uploaded_by        uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  unique (bucket, path)
);
create index attachments_lead_idx    on public.attachments (lead_id);
create index attachments_client_idx  on public.attachments (client_id);
create index attachments_project_idx on public.attachments (project_id);

-- 3.12 Logs de atividade (somente leitura para a equipe; escrita via funções)
create table public.activity_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references public.profiles (id) on delete set null,
  action       text not null check (char_length(action) <= 60),
  entity_type  text not null check (char_length(entity_type) <= 60),
  entity_id    uuid,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index activity_logs_entity_idx  on public.activity_logs (entity_type, entity_id);
create index activity_logs_created_idx on public.activity_logs (created_at desc);

-- 3.13 Controle de taxa (anti-spam). Sem acesso direto por nenhum papel.
create table public.rate_limits (
  id          bigint generated always as identity primary key,
  bucket      text not null,
  key         text not null,
  created_at  timestamptz not null default now()
);
create index rate_limits_lookup_idx on public.rate_limits (bucket, key, created_at desc);

-- updated_at triggers
create trigger trg_profiles_updated       before update on public.profiles       for each row execute function public.set_updated_at();
create trigger trg_clients_updated        before update on public.clients        for each row execute function public.set_updated_at();
create trigger trg_services_updated       before update on public.services       for each row execute function public.set_updated_at();
create trigger trg_leads_updated          before update on public.leads          for each row execute function public.set_updated_at();
create trigger trg_proposals_updated      before update on public.proposals      for each row execute function public.set_updated_at();
create trigger trg_projects_updated       before update on public.projects       for each row execute function public.set_updated_at();
create trigger trg_project_stages_updated before update on public.project_stages for each row execute function public.set_updated_at();
create trigger trg_project_tasks_updated  before update on public.project_tasks  for each row execute function public.set_updated_at();
create trigger trg_portfolio_updated      before update on public.portfolio      for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 4. FUNÇÕES DE PERMISSÃO (SECURITY DEFINER, sem recursão de RLS)
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and not is_blocked
  );
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'staff') and not is_blocked
  );
$$;

create or replace function public.current_client_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
  from public.clients c
  join public.profiles p on p.id = c.profile_id
  where c.profile_id = auth.uid() and not p.is_blocked
  limit 1;
$$;

-- Contexto de sistema: SQL Editor, service_role ou triggers internos do Auth.
create or replace function public.is_system_context()
returns boolean language sql stable set search_path = '' as $$
  select auth.uid() is null
     and current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin', 'service_role');
$$;

-- ---------------------------------------------------------------------
-- 5. FUNÇÕES AUXILIARES (logs, notificações, taxa)
-- ---------------------------------------------------------------------
create or replace function public.log_activity(p_action text, p_entity_type text, p_entity_id uuid, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activity_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), left(p_action, 60), left(p_entity_type, 60), p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

create or replace function public.notify_staff(p_type text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
  select p.id, p_type, left(p_title, 160), left(p_body, 1000), p_link
  from public.profiles p
  where p.role in ('admin', 'staff') and not p.is_blocked
    and p.id is distinct from auth.uid();
end;
$$;

create or replace function public.notify_client(p_client_id uuid, p_type text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
  select c.profile_id, p_type, left(p_title, 160), left(p_body, 1000), p_link
  from public.clients c
  where c.id = p_client_id and c.profile_id is not null
    and c.profile_id is distinct from auth.uid();
end;
$$;

-- Retorna true se a ação ainda está dentro do limite; registra a tentativa.
create or replace function public.check_rate_limit(p_bucket text, p_key text, p_max integer, p_window interval)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if p_key is null or p_key = '' then
    p_key := 'unknown';
  end if;
  delete from public.rate_limits where created_at < now() - interval '1 day';
  select count(*) into v_count from public.rate_limits
   where bucket = p_bucket and key = p_key and created_at > now() - p_window;
  if v_count >= p_max then
    return false;
  end if;
  insert into public.rate_limits (bucket, key) values (p_bucket, p_key);
  return true;
end;
$$;

-- Hash do IP do requisitante (cabeçalhos repassados pelo PostgREST). Nunca armazena o IP puro.
create or replace function public.request_ip_hash()
returns text language plpgsql stable set search_path = '' as $$
declare
  v_headers json;
  v_ip text;
begin
  begin
    v_headers := current_setting('request.headers', true)::json;
  exception when others then
    v_headers := null;
  end;
  v_ip := coalesce(split_part(v_headers ->> 'x-forwarded-for', ',', 1), v_headers ->> 'x-real-ip', 'unknown');
  return encode(extensions.digest(btrim(v_ip) || ':caiosystem', 'sha256'), 'hex');
end;
$$;

-- Log automático de alterações (lista apenas os campos alterados).
create or replace function public.trg_log_changes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_changed jsonb;
  v_id uuid;
begin
  if tg_op = 'DELETE' then
    v_id := old.id;
    v_changed := '{}'::jsonb;
  elsif tg_op = 'INSERT' then
    v_id := new.id;
    v_changed := '{}'::jsonb;
  else
    v_id := new.id;
    select coalesce(jsonb_agg(n.key), '[]'::jsonb) into v_changed
      from jsonb_each(to_jsonb(new)) n
     where n.key not in ('updated_at')
       and (to_jsonb(old) -> n.key) is distinct from n.value;
    if v_changed = '[]'::jsonb then
      return new;
    end if;
    v_changed := jsonb_build_object('changed', v_changed);
  end if;
  insert into public.activity_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, v_id, v_changed);
  return coalesce(new, old);
end;
$$;

create trigger trg_log_clients    after insert or update or delete on public.clients    for each row execute function public.trg_log_changes();
create trigger trg_log_leads      after update or delete           on public.leads      for each row execute function public.trg_log_changes();
create trigger trg_log_proposals  after insert or update or delete on public.proposals  for each row execute function public.trg_log_changes();
create trigger trg_log_projects   after insert or update or delete on public.projects   for each row execute function public.trg_log_changes();
create trigger trg_log_services   after insert or update or delete on public.services   for each row execute function public.trg_log_changes();
create trigger trg_log_portfolio  after insert or update or delete on public.portfolio  for each row execute function public.trg_log_changes();
create trigger trg_log_profiles   after update                     on public.profiles   for each row execute function public.trg_log_changes();

-- ---------------------------------------------------------------------
-- 6. AUTENTICAÇÃO: perfis, vínculo com clientes e proteção de papéis
-- ---------------------------------------------------------------------

-- Vincula o usuário (com e-mail CONFIRMADO) a um registro de cliente.
create or replace function public.link_user_to_client(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_client_id uuid;
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if not found or v_profile.role <> 'client' then
    return;
  end if;

  select id into v_client_id from public.clients where profile_id = p_user_id;

  if v_client_id is null then
    select id into v_client_id from public.clients
     where lower(email) = lower(v_profile.email) and profile_id is null
     limit 1;
    if v_client_id is not null then
      update public.clients set profile_id = p_user_id where id = v_client_id;
    elsif not exists (select 1 from public.clients where lower(email) = lower(v_profile.email)) then
      insert into public.clients (profile_id, name, email, phone, company)
      values (p_user_id,
              coalesce(nullif(v_profile.full_name, ''), split_part(v_profile.email, '@', 1)),
              v_profile.email, v_profile.phone, v_profile.company)
      returning id into v_client_id;
      perform public.notify_staff('client.created', 'Novo cliente cadastrado no portal',
        coalesce(nullif(v_profile.full_name, ''), v_profile.email), '#clientes');
    end if;
  end if;

  if v_client_id is not null then
    update public.leads set client_id = v_client_id, profile_id = coalesce(profile_id, p_user_id)
     where lower(email) = lower(v_profile.email) and client_id is null;
  end if;
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- O papel é SEMPRE 'client'. Metadados enviados no cadastro nunca definem papel.
  insert into public.profiles (id, email, full_name, phone, company, role)
  values (
    new.id,
    new.email,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    left(nullif(new.raw_user_meta_data ->> 'phone', ''), 30),
    left(nullif(new.raw_user_meta_data ->> 'company', ''), 120),
    'client'
  )
  on conflict (id) do nothing;

  if new.email_confirmed_at is not null then
    perform public.link_user_to_client(new.id);
  end if;
  return new;
end;
$$;

create or replace function public.handle_user_updated()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    perform public.link_user_to_client(new.id);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
create trigger on_auth_user_updated after update on auth.users
  for each row execute function public.handle_user_updated();

-- Impede auto-promoção, auto-desbloqueio e troca de e-mail fora do fluxo do Auth.
create or replace function public.protect_profile()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.created_at <> old.created_at then
    raise exception 'Campos imutáveis do perfil não podem ser alterados.' using errcode = '42501';
  end if;

  if new.email is distinct from old.email and not public.is_system_context() then
    raise exception 'O e-mail deve ser alterado pelo fluxo de autenticação.' using errcode = '42501';
  end if;

  if new.role is distinct from old.role or new.is_blocked is distinct from old.is_blocked then
    if public.is_system_context() then
      return new;
    end if;
    if not public.is_admin() then
      raise exception 'Apenas administradores podem alterar funções ou bloqueios.' using errcode = '42501';
    end if;
    if old.id = auth.uid() then
      raise exception 'Você não pode alterar a sua própria função ou bloqueio.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_profiles_protect before update on public.profiles
  for each row execute function public.protect_profile();

-- ---------------------------------------------------------------------
-- 7. LEADS: protocolo, histórico e notificações
-- ---------------------------------------------------------------------
create or replace function public.leads_before_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.protocol := 'CS-' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY') || '-'
                  || lpad(nextval('public.lead_protocol_seq')::text, 6, '0');
  return new;
end;
$$;
create trigger trg_leads_protocol before insert on public.leads
  for each row execute function public.leads_before_insert();

create or replace function public.leads_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.lead_status_history (lead_id, status, changed_by) values (new.id, new.status, auth.uid());
    perform public.notify_staff(
      'lead.created',
      case when new.source = 'contato' then 'Nova mensagem de contato' else 'Nova solicitação de orçamento' end,
      new.protocol || ' — ' || new.full_name || coalesce(' (' || nullif(new.company, '') || ')', ''),
      '#leads/' || new.id::text);
    insert into public.activity_logs (actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'insert', 'leads', new.id, jsonb_build_object('protocol', new.protocol, 'source', new.source));
  elsif new.status is distinct from old.status then
    insert into public.lead_status_history (lead_id, status, changed_by) values (new.id, new.status, auth.uid());
    if new.client_id is not null then
      perform public.notify_client(new.client_id, 'lead.status', 'Sua solicitação foi atualizada',
        new.protocol || ': ' || new.status::text, '#solicitacoes');
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_leads_after after insert or update on public.leads
  for each row execute function public.leads_after_change();

-- ---------------------------------------------------------------------
-- 8. PROPOSTAS: número, totais, eventos e notificações
-- ---------------------------------------------------------------------
create or replace function public.proposals_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.number := 'PRP-' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY') || '-'
                  || lpad(nextval('public.proposal_number_seq')::text, 4, '0');
    new.subtotal := 0;
  else
    new.number := old.number;
    new.client_id := case when old.status = 'draft' then new.client_id else old.client_id end;
  end if;

  if new.discount > new.subtotal then
    new.discount := new.subtotal;
  end if;
  new.total := greatest(new.subtotal - new.discount, 0);

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'sent' then
      if new.subtotal <= 0 then
        raise exception 'Adicione ao menos um item com valor antes de enviar a proposta.' using errcode = '22023';
      end if;
      new.sent_at := now();
      new.responded_at := null;
      new.client_response_note := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_proposals_before before insert or update on public.proposals
  for each row execute function public.proposals_before_write();

create or replace function public.proposals_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.proposal_events (proposal_id, action, actor_id) values (new.id, 'created', auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.proposal_events (proposal_id, action, note, actor_id)
    values (new.id,
            case when new.status in ('sent', 'viewed', 'approved', 'rejected', 'changes_requested', 'expired', 'cancelled')
                 then new.status::text else 'updated' end,
            case when new.status in ('approved', 'rejected', 'changes_requested') then new.client_response_note end,
            auth.uid());
    if new.status = 'sent' then
      perform public.notify_client(new.client_id, 'proposal.sent', 'Você recebeu uma proposta comercial',
        new.number || ' — ' || new.title, '#propostas/' || new.id::text);
      if new.lead_id is not null then
        update public.leads set status = 'proposal_sent' where id = new.lead_id and status not in ('won', 'lost');
      end if;
    elsif new.status in ('approved', 'rejected', 'changes_requested') then
      perform public.notify_staff('proposal.' || new.status::text,
        case new.status when 'approved' then 'Proposta aprovada'
                        when 'rejected' then 'Proposta recusada'
                        else 'Cliente solicitou alterações' end,
        new.number || ' — ' || new.title, '#propostas/' || new.id::text);
      if new.lead_id is not null and new.status = 'approved' then
        update public.leads set status = 'won' where id = new.lead_id;
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_proposals_after after insert or update on public.proposals
  for each row execute function public.proposals_after_change();

create or replace function public.proposal_items_guard_and_total()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_proposal_id uuid := coalesce(new.proposal_id, old.proposal_id);
  v_status public.proposal_status;
begin
  select status into v_status from public.proposals where id = v_proposal_id;
  if v_status = 'approved' then
    raise exception 'Itens de propostas aprovadas não podem ser alterados.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger trg_proposal_items_guard before insert or update or delete on public.proposal_items
  for each row execute function public.proposal_items_guard_and_total();

create or replace function public.proposal_items_recalc()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_proposal_id uuid := coalesce(new.proposal_id, old.proposal_id);
begin
  update public.proposals p
     set subtotal = coalesce((select sum(i.total) from public.proposal_items i where i.proposal_id = v_proposal_id), 0)
   where p.id = v_proposal_id;
  return null;
end;
$$;
create trigger trg_proposal_items_recalc after insert or update or delete on public.proposal_items
  for each row execute function public.proposal_items_recalc();

-- ---------------------------------------------------------------------
-- 9. PROJETOS, MENSAGENS E ANEXOS: notificações
-- ---------------------------------------------------------------------
create or replace function public.projects_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_client(new.client_id, 'project.created', 'Novo projeto iniciado', new.name, '#projetos/' || new.id::text);
  elsif new.status is distinct from old.status then
    perform public.notify_client(new.client_id, 'project.status', 'Status do projeto atualizado',
      new.name || ': ' || new.status::text, '#projetos/' || new.id::text);
  end if;
  return new;
end;
$$;
create trigger trg_projects_after after insert or update on public.projects
  for each row execute function public.projects_after_change();

create or replace function public.projects_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    new.completed_at := now();
    new.progress := 100;
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger trg_projects_before before insert or update on public.projects
  for each row execute function public.projects_before_write();

create or replace function public.stages_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger trg_stages_before before insert or update on public.project_stages
  for each row execute function public.stages_before_write();

create or replace function public.project_updates_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_project public.projects;
begin
  if not new.is_internal then
    select * into v_project from public.projects where id = new.project_id;
    perform public.notify_client(v_project.client_id, 'project.update', 'Nova atualização no projeto',
      v_project.name || ': ' || new.title, '#projetos/' || new.project_id::text);
  end if;
  return new;
end;
$$;
create trigger trg_project_updates_after after insert on public.project_updates
  for each row execute function public.project_updates_after_insert();

create or replace function public.messages_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.sender_id := auth.uid();
  new.from_staff := public.is_staff();
  new.read_at := null;
  new.body := btrim(new.body);
  return new;
end;
$$;
create trigger trg_messages_before before insert on public.messages
  for each row execute function public.messages_before_insert();

create or replace function public.messages_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  if new.from_staff then
    perform public.notify_client(new.client_id, 'message.new', 'Nova mensagem da CaioSystem', left(new.body, 140), '#mensagens');
  else
    select name into v_name from public.clients where id = new.client_id;
    perform public.notify_staff('message.new', 'Nova mensagem de ' || coalesce(v_name, 'cliente'), left(new.body, 140), '#mensagens/' || new.client_id::text);
  end if;
  return new;
end;
$$;
create trigger trg_messages_after after insert on public.messages
  for each row execute function public.messages_after_insert();

create or replace function public.attachments_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.uploaded_by := coalesce(auth.uid(), new.uploaded_by);
  if not public.is_staff() and not public.is_system_context() then
    new.visible_to_client := true;
  end if;
  return new;
end;
$$;
create trigger trg_attachments_before before insert on public.attachments
  for each row execute function public.attachments_before_insert();

create or replace function public.attachments_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_id is not null and new.visible_to_client and public.is_staff() then
    perform public.notify_client(new.client_id, 'file.new', 'Novo arquivo disponível', new.file_name, '#arquivos');
  elsif new.client_id is not null and not public.is_staff() and auth.uid() is not null then
    perform public.notify_staff('file.new', 'Cliente enviou um arquivo', new.file_name, '#clientes/' || new.client_id::text);
  end if;
  return new;
end;
$$;
create trigger trg_attachments_after after insert on public.attachments
  for each row execute function public.attachments_after_insert();

create or replace function public.portfolio_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not old.is_published) then
    new.published_at := now();
  end if;
  return new;
end;
$$;
create trigger trg_portfolio_before before insert or update on public.portfolio
  for each row execute function public.portfolio_before_write();

-- ---------------------------------------------------------------------
-- 10. RPCs PÚBLICAS (validação no servidor)
-- ---------------------------------------------------------------------

-- 10.1 Envio de orçamento ou contato (visitantes e clientes logados)
create or replace function public.submit_lead(p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_source  text := coalesce(nullif(btrim(p_data ->> 'source'), ''), 'orcamento');
  v_name    text := btrim(coalesce(p_data ->> 'full_name', ''));
  v_email   text := lower(btrim(coalesce(p_data ->> 'email', '')));
  v_phone   text := nullif(regexp_replace(coalesce(p_data ->> 'phone', ''), '[^0-9+() -]', '', 'g'), '');
  v_problem text := btrim(coalesce(p_data ->> 'problem_description', ''));
  v_service public.services;
  v_ip      text := public.request_ip_hash();
  v_lead    public.leads;
  v_client  uuid := public.current_client_id();
begin
  -- Honeypot: campo invisível que humanos não preenchem.
  if coalesce(btrim(p_data ->> 'website'), '') <> '' then
    raise exception 'Não foi possível processar o envio.' using errcode = '22023';
  end if;
  if v_source not in ('orcamento', 'contato') then
    raise exception 'Origem inválida.' using errcode = '22023';
  end if;
  if char_length(v_name) < 3 or char_length(v_name) > 120 then
    raise exception 'Informe seu nome completo.' using errcode = '22023';
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(v_email) > 254 then
    raise exception 'Informe um e-mail válido.' using errcode = '22023';
  end if;
  if char_length(v_problem) < 10 or char_length(v_problem) > 5000 then
    raise exception 'Descreva sua necessidade com pelo menos 10 caracteres.' using errcode = '22023';
  end if;
  if coalesce((p_data ->> 'consent')::boolean, false) is not true then
    raise exception 'É necessário aceitar o uso dos dados para atendimento.' using errcode = '22023';
  end if;

  if v_source = 'orcamento' then
    if v_phone is null or char_length(regexp_replace(v_phone, '\D', '', 'g')) < 10 then
      raise exception 'Informe um telefone/WhatsApp válido com DDD.' using errcode = '22023';
    end if;
    if nullif(p_data ->> 'service_id', '') is not null then
      select * into v_service from public.services
       where id = (p_data ->> 'service_id')::uuid and is_active;
      if not found then
        raise exception 'Serviço inválido.' using errcode = '22023';
      end if;
    elsif nullif(btrim(p_data ->> 'service_name'), '') is null then
      raise exception 'Selecione o serviço desejado.' using errcode = '22023';
    end if;
  end if;

  -- Anti-spam: limites por IP e por e-mail.
  if not public.check_rate_limit('lead_ip', v_ip, 5, interval '1 hour') then
    raise exception 'Muitas solicitações em pouco tempo. Tente novamente mais tarde.' using errcode = '54000';
  end if;
  if not public.check_rate_limit('lead_email', v_email, 3, interval '1 hour') then
    raise exception 'Já recebemos solicitações recentes deste e-mail. Aguarde nosso retorno.' using errcode = '54000';
  end if;

  insert into public.leads (
    source, full_name, email, phone, company, segment, service_id, service_name, subject,
    problem_description, project_goal, desired_features, budget_range, deadline,
    client_id, profile_id, ip_hash, consent
  ) values (
    v_source, v_name, v_email, left(v_phone, 30),
    left(nullif(btrim(p_data ->> 'company'), ''), 120),
    left(nullif(btrim(p_data ->> 'segment'), ''), 80),
    v_service.id,
    left(coalesce(v_service.title, nullif(btrim(p_data ->> 'service_name'), '')), 120),
    left(nullif(btrim(p_data ->> 'subject'), ''), 160),
    v_problem,
    left(nullif(btrim(p_data ->> 'project_goal'), ''), 3000),
    left(nullif(btrim(p_data ->> 'desired_features'), ''), 5000),
    left(nullif(btrim(p_data ->> 'budget_range'), ''), 60),
    left(nullif(btrim(p_data ->> 'deadline'), ''), 60),
    coalesce(v_client, (select c.id from public.clients c where lower(c.email) = v_email limit 1)),
    auth.uid(), v_ip, true
  ) returning * into v_lead;

  return jsonb_build_object(
    'protocol', v_lead.protocol,
    'upload_token', v_lead.upload_token,
    'created_at', v_lead.created_at
  );
end;
$$;

-- 10.2 Registro de anexo enviado junto com a solicitação
create or replace function public.can_upload_lead_file(p_path text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_token text := split_part(p_path, '/', 1);
  v_count integer;
begin
  if v_token !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  if not exists (select 1 from public.leads
                  where upload_token = v_token::uuid and created_at > now() - interval '2 hours') then
    return false;
  end if;
  select count(*) into v_count from storage.objects
   where bucket_id = 'lead-attachments' and name like v_token || '/%';
  return v_count < 5;
end;
$$;

create or replace function public.register_lead_attachment(p_token uuid, p_path text, p_file_name text, p_mime text, p_size bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads;
  v_id uuid;
begin
  select * into v_lead from public.leads where upload_token = p_token and created_at > now() - interval '2 hours';
  if not found then
    raise exception 'Prazo para envio de anexos expirado.' using errcode = '42501';
  end if;
  if split_part(p_path, '/', 1) <> p_token::text or p_path like '%..%' then
    raise exception 'Caminho de arquivo inválido.' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'lead-attachments' and name = p_path) then
    raise exception 'Arquivo não encontrado no armazenamento.' using errcode = '22023';
  end if;
  if (select count(*) from public.attachments where lead_id = v_lead.id) >= 5 then
    raise exception 'Limite de 5 anexos por solicitação.' using errcode = '22023';
  end if;
  insert into public.attachments (bucket, path, file_name, mime_type, size_bytes, lead_id, client_id, visible_to_client)
  values ('lead-attachments', p_path, left(regexp_replace(p_file_name, '[\r\n<>]', '', 'g'), 200), left(p_mime, 120), p_size,
          v_lead.id, v_lead.client_id, true)
  returning id into v_id;
  return v_id;
end;
$$;

-- 10.3 Acompanhamento público por protocolo + e-mail
create or replace function public.track_lead(p_protocol text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads;
begin
  if not public.check_rate_limit('track_ip', public.request_ip_hash(), 20, interval '10 minutes') then
    raise exception 'Muitas consultas em pouco tempo. Aguarde alguns minutos.' using errcode = '54000';
  end if;
  select * into v_lead from public.leads
   where protocol = upper(btrim(p_protocol)) and lower(email) = lower(btrim(p_email));
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'protocol', v_lead.protocol,
    'status', v_lead.status,
    'service_name', v_lead.service_name,
    'source', v_lead.source,
    'created_at', v_lead.created_at,
    'updated_at', v_lead.updated_at,
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('status', h.status, 'created_at', h.created_at) order by h.created_at)
      from public.lead_status_history h where h.lead_id = v_lead.id), '[]'::jsonb)
  );
end;
$$;

-- 10.4 Solicitações do cliente logado (somente campos seguros)
create or replace function public.client_list_requests()
returns table (id uuid, protocol text, source text, service_name text, subject text, problem_description text,
               budget_range text, deadline text, status public.lead_status, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.protocol, l.source, l.service_name, l.subject, l.problem_description,
         l.budget_range, l.deadline, l.status, l.created_at, l.updated_at
    from public.leads l
   where auth.uid() is not null
     and (l.profile_id = auth.uid() or (l.client_id is not null and l.client_id = public.current_client_id()))
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_blocked)
   order by l.created_at desc;
$$;

-- 10.5 Proposta: marcar como visualizada
create or replace function public.mark_proposal_viewed(p_proposal_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.proposals
     set status = 'viewed', viewed_at = now()
   where id = p_proposal_id
     and client_id = public.current_client_id()
     and status = 'sent';
end;
$$;

-- 10.6 Proposta: aprovar, recusar ou solicitar alterações
create or replace function public.respond_proposal(p_proposal_id uuid, p_action text, p_note text default null)
returns public.proposal_status language plpgsql security definer set search_path = '' as $$
declare
  v_prop public.proposals;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_new  public.proposal_status;
begin
  select * into v_prop from public.proposals
   where id = p_proposal_id and client_id = public.current_client_id()
   for update;
  if not found then
    raise exception 'Proposta não encontrada.' using errcode = '42501';
  end if;
  if v_prop.status not in ('sent', 'viewed') then
    raise exception 'Esta proposta não está aguardando resposta.' using errcode = '22023';
  end if;
  if v_prop.valid_until is not null and v_prop.valid_until < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'O prazo de validade desta proposta expirou. Solicite uma nova proposta.' using errcode = '22023';
  end if;

  v_new := case p_action
             when 'approve' then 'approved'::public.proposal_status
             when 'reject'  then 'rejected'::public.proposal_status
             when 'changes' then 'changes_requested'::public.proposal_status
           end;
  if v_new is null then
    raise exception 'Ação inválida.' using errcode = '22023';
  end if;
  if v_new = 'changes_requested' and (v_note is null or char_length(v_note) < 5) then
    raise exception 'Descreva as alterações desejadas.' using errcode = '22023';
  end if;

  update public.proposals
     set status = v_new, responded_at = now(), client_response_note = left(v_note, 3000)
   where id = v_prop.id;
  return v_new;
end;
$$;

-- 10.7 Notificações e mensagens lidas
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null
     and (p_ids is null or id = any (p_ids));
$$;

create or replace function public.mark_messages_read(p_client_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.is_staff() then
    update public.messages set read_at = now()
     where client_id = p_client_id and read_at is null and not from_staff;
  elsif p_client_id = public.current_client_id() then
    update public.messages set read_at = now()
     where client_id = p_client_id and read_at is null and from_staff;
  else
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
end;
$$;

-- 10.8 Indicadores do painel administrativo
create or replace function public.admin_dashboard_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if not public.is_staff() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'clients_total',        (select count(*) from public.clients),
    'leads_total',          (select count(*) from public.leads),
    'leads_pending',        (select count(*) from public.leads where status in ('new', 'in_review')),
    'proposals_sent',       (select count(*) from public.proposals where status in ('sent', 'viewed', 'changes_requested')),
    'proposals_approved',   (select count(*) from public.proposals where status = 'approved'),
    'proposals_total',      (select count(*) from public.proposals where status <> 'draft'),
    'projects_active',      (select count(*) from public.projects where status in ('planning', 'in_progress', 'review', 'paused')),
    'projects_completed',   (select count(*) from public.projects where status = 'completed'),
    'revenue_approved',     (select coalesce(sum(total), 0) from public.proposals where status = 'approved'),
    'revenue_pipeline',     (select coalesce(sum(total), 0) from public.proposals where status in ('sent', 'viewed', 'changes_requested')),
    'revenue_month',        (select coalesce(sum(total), 0) from public.proposals
                              where status = 'approved' and responded_at >= date_trunc('month', now())),
    'leads_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'total', coalesce(c.total, 0)) order by m), '[]'::jsonb)
      from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m
      left join (select date_trunc('month', created_at) mm, count(*) total from public.leads group by 1) c on c.mm = m),
    'revenue_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'total', coalesce(c.total, 0)) order by m), '[]'::jsonb)
      from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m
      left join (select date_trunc('month', responded_at) mm, sum(total) total from public.proposals
                  where status = 'approved' group by 1) c on c.mm = m),
    'leads_by_status', (
      select coalesce(jsonb_object_agg(status, total), '{}'::jsonb)
      from (select status, count(*) total from public.leads group by status) s),
    'leads_by_service', (
      select coalesce(jsonb_agg(jsonb_build_object('service', service, 'total', total) order by total desc), '[]'::jsonb)
      from (select coalesce(service_name, 'Contato geral') service, count(*) total from public.leads
             group by 1 order by 2 desc limit 6) s)
  ) into v;
  return v;
end;
$$;

-- ---------------------------------------------------------------------
-- 11. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.clients             enable row level security;
alter table public.services            enable row level security;
alter table public.leads               enable row level security;
alter table public.lead_status_history enable row level security;
alter table public.lead_interactions   enable row level security;
alter table public.proposals           enable row level security;
alter table public.proposal_items      enable row level security;
alter table public.proposal_events     enable row level security;
alter table public.projects            enable row level security;
alter table public.project_stages      enable row level security;
alter table public.project_tasks       enable row level security;
alter table public.project_updates     enable row level security;
alter table public.messages            enable row level security;
alter table public.notifications       enable row level security;
alter table public.portfolio           enable row level security;
alter table public.portfolio_images    enable row level security;
alter table public.testimonials        enable row level security;
alter table public.attachments         enable row level security;
alter table public.activity_logs       enable row level security;
alter table public.rate_limits         enable row level security;

-- profiles
create policy "profiles: ler o próprio ou equipe" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_staff());
create policy "profiles: atualizar o próprio" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles: admin atualiza" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- clients (somente equipe; o cliente acessa seus dados por outras tabelas)
create policy "clients: equipe lê"        on public.clients for select to authenticated using (public.is_staff());
create policy "clients: equipe cria"      on public.clients for insert to authenticated with check (public.is_staff());
create policy "clients: equipe atualiza"  on public.clients for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "clients: admin exclui"     on public.clients for delete to authenticated using (public.is_admin());

-- services
create policy "services: público lê ativos" on public.services
  for select to anon, authenticated using (is_active or public.is_staff());
create policy "services: equipe cria"     on public.services for insert to authenticated with check (public.is_staff());
create policy "services: equipe atualiza" on public.services for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "services: admin exclui"    on public.services for delete to authenticated using (public.is_admin());

-- leads (inserção pública somente via submit_lead)
create policy "leads: equipe lê"       on public.leads for select to authenticated using (public.is_staff());
create policy "leads: equipe cria"     on public.leads for insert to authenticated with check (public.is_staff() and source = 'admin');
create policy "leads: equipe atualiza" on public.leads for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "leads: admin exclui"    on public.leads for delete to authenticated using (public.is_admin());

create policy "lead_status_history: equipe lê" on public.lead_status_history for select to authenticated using (public.is_staff());

create policy "lead_interactions: equipe lê"   on public.lead_interactions for select to authenticated using (public.is_staff());
create policy "lead_interactions: equipe cria" on public.lead_interactions for insert to authenticated
  with check (public.is_staff() and created_by = auth.uid());
create policy "lead_interactions: autor/admin exclui" on public.lead_interactions for delete to authenticated
  using (public.is_admin() or (public.is_staff() and created_by = auth.uid()));

-- proposals
create policy "proposals: equipe lê" on public.proposals for select to authenticated using (public.is_staff());
create policy "proposals: cliente lê as suas" on public.proposals for select to authenticated
  using (client_id = public.current_client_id() and status <> 'draft');
create policy "proposals: equipe cria"     on public.proposals for insert to authenticated with check (public.is_staff());
create policy "proposals: equipe atualiza" on public.proposals for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "proposals: admin exclui"    on public.proposals for delete to authenticated using (public.is_admin() and status in ('draft', 'cancelled'));

create policy "proposal_items: equipe gerencia" on public.proposal_items for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "proposal_items: cliente lê" on public.proposal_items for select to authenticated
  using (exists (select 1 from public.proposals p where p.id = proposal_id
                  and p.client_id = public.current_client_id() and p.status <> 'draft'));

create policy "proposal_events: equipe lê" on public.proposal_events for select to authenticated using (public.is_staff());
create policy "proposal_events: cliente lê" on public.proposal_events for select to authenticated
  using (exists (select 1 from public.proposals p where p.id = proposal_id
                  and p.client_id = public.current_client_id() and p.status <> 'draft'));

-- projects e filhos
create policy "projects: equipe gerencia" on public.projects for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "projects: cliente lê os seus" on public.projects for select to authenticated
  using (client_id = public.current_client_id());

create policy "project_stages: equipe gerencia" on public.project_stages for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "project_stages: cliente lê" on public.project_stages for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.client_id = public.current_client_id()));

create policy "project_tasks: equipe gerencia" on public.project_tasks for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "project_tasks: cliente lê visíveis" on public.project_tasks for select to authenticated
  using (is_visible_to_client and exists (select 1 from public.projects p where p.id = project_id and p.client_id = public.current_client_id()));

create policy "project_updates: equipe gerencia" on public.project_updates for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "project_updates: cliente lê públicas" on public.project_updates for select to authenticated
  using (not is_internal and exists (select 1 from public.projects p where p.id = project_id and p.client_id = public.current_client_id()));

-- messages
create policy "messages: equipe lê" on public.messages for select to authenticated using (public.is_staff());
create policy "messages: equipe envia" on public.messages for insert to authenticated with check (public.is_staff());
create policy "messages: cliente lê a sua conversa" on public.messages for select to authenticated
  using (client_id = public.current_client_id());
create policy "messages: cliente envia na sua conversa" on public.messages for insert to authenticated
  with check (
    client_id = public.current_client_id()
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.client_id = public.current_client_id()))
  );

-- notifications (inserção apenas por funções internas)
create policy "notifications: ler as próprias"   on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "notifications: excluir as próprias" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- portfolio
create policy "portfolio: público lê publicados" on public.portfolio for select to anon, authenticated
  using (is_published or public.is_staff());
create policy "portfolio: equipe cria"     on public.portfolio for insert to authenticated with check (public.is_staff());
create policy "portfolio: equipe atualiza" on public.portfolio for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "portfolio: admin exclui"    on public.portfolio for delete to authenticated using (public.is_admin());

create policy "portfolio_images: público lê" on public.portfolio_images for select to anon, authenticated
  using (exists (select 1 from public.portfolio p where p.id = portfolio_id and (p.is_published or public.is_staff())));
create policy "portfolio_images: equipe gerencia" on public.portfolio_images for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- testimonials
create policy "testimonials: público lê publicados" on public.testimonials for select to anon, authenticated
  using (is_published or public.is_staff());
create policy "testimonials: equipe gerencia" on public.testimonials for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- attachments
create policy "attachments: equipe gerencia" on public.attachments for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "attachments: cliente lê visíveis" on public.attachments for select to authenticated
  using (visible_to_client and client_id = public.current_client_id());
create policy "attachments: cliente registra uploads" on public.attachments for insert to authenticated
  with check (
    bucket = 'project-files'
    and client_id = public.current_client_id()
    and lead_id is null and proposal_id is null
    and split_part(path, '/', 1) = public.current_client_id()::text
    and split_part(path, '/', 2) = 'uploads'
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.client_id = public.current_client_id()))
  );

-- activity_logs (somente leitura pela equipe)
create policy "activity_logs: equipe lê" on public.activity_logs for select to authenticated using (public.is_staff());

-- rate_limits: nenhuma política = nenhum acesso direto.

-- ---------------------------------------------------------------------
-- 12. PERMISSÕES DE EXECUÇÃO DAS FUNÇÕES
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

-- Usadas dentro das políticas RLS (também avaliadas para visitantes anônimos).
grant execute on function public.is_admin()                to anon, authenticated;
grant execute on function public.is_staff()                to anon, authenticated;
grant execute on function public.current_client_id()       to anon, authenticated;
grant execute on function public.is_system_context()       to anon, authenticated;
grant execute on function public.submit_lead(jsonb)        to anon, authenticated;
grant execute on function public.can_upload_lead_file(text) to anon, authenticated;
grant execute on function public.register_lead_attachment(uuid, text, text, text, bigint) to anon, authenticated;
grant execute on function public.track_lead(text, text)    to anon, authenticated;
grant execute on function public.client_list_requests()    to authenticated;
grant execute on function public.mark_proposal_viewed(uuid) to authenticated;
grant execute on function public.respond_proposal(uuid, text, text) to authenticated;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
grant execute on function public.mark_messages_read(uuid)  to authenticated;
grant execute on function public.admin_dashboard_stats()   to authenticated;

-- Funções de trigger e auxiliares internas continuam sem EXECUTE para anon/authenticated.
-- (Triggers não exigem EXECUTE do usuário que dispara o evento.)

-- Sequências usadas pelos triggers de numeração (inserções feitas pela equipe).
grant usage, select on sequence public.lead_protocol_seq   to authenticated;
grant usage, select on sequence public.proposal_number_seq to authenticated;

-- Tabelas: rate_limits nunca acessível pelas APIs.
revoke all on table public.rate_limits from anon, authenticated;
-- Visitantes anônimos só leem conteúdo público.
revoke insert, update, delete on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- 13. SUPABASE STORAGE
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('public-assets', 'public-assets', true, 5242880,
     array['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('lead-attachments', 'lead-attachments', false, 10485760,
     array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain',
           'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
           'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
           'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']),
  ('project-files', 'project-files', false, 26214400,
     array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'text/csv',
           'application/zip', 'application/x-zip-compressed',
           'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
           'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
           'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- public-assets: leitura pública, escrita somente equipe
create policy "public-assets: leitura pública" on storage.objects for select to anon, authenticated
  using (bucket_id = 'public-assets');
create policy "public-assets: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'public-assets' and public.is_staff());
create policy "public-assets: equipe atualiza" on storage.objects for update to authenticated
  using (bucket_id = 'public-assets' and public.is_staff());
create policy "public-assets: equipe exclui" on storage.objects for delete to authenticated
  using (bucket_id = 'public-assets' and public.is_staff());

-- lead-attachments: envio com token temporário da solicitação; leitura somente equipe
create policy "lead-attachments: envio com token" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'lead-attachments' and public.can_upload_lead_file(name));
create policy "lead-attachments: equipe lê" on storage.objects for select to authenticated
  using (bucket_id = 'lead-attachments' and public.is_staff());
create policy "lead-attachments: equipe exclui" on storage.objects for delete to authenticated
  using (bucket_id = 'lead-attachments' and public.is_staff());

-- project-files: pasta por cliente  {client_id}/{project_id|geral|uploads}/{arquivo}
create policy "project-files: equipe gerencia" on storage.objects for all to authenticated
  using (bucket_id = 'project-files' and public.is_staff())
  with check (bucket_id = 'project-files' and public.is_staff());
create policy "project-files: cliente lê os seus" on storage.objects for select to authenticated
  using (
    bucket_id = 'project-files'
    and split_part(name, '/', 1) = public.current_client_id()::text
    and exists (select 1 from public.attachments a
                 where a.bucket = 'project-files' and a.path = name and a.visible_to_client)
  );
create policy "project-files: cliente envia na pasta uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'project-files'
    and split_part(name, '/', 1) = public.current_client_id()::text
    and split_part(name, '/', 2) = 'uploads'
  );

-- ---------------------------------------------------------------------
-- 14. REALTIME
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.notifications;
  end if;
end;
$$;

-- =====================================================================
-- FIM DO ESQUEMA
-- =====================================================================
