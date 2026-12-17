-- =====================================================================
-- CAIOSYSTEM — LIMPEZA DE INSTALAÇÃO INCOMPLETA
-- Use SOMENTE se uma execução anterior do schema.sql parou no meio e agora
-- aparece "already exists". Remove apenas objetos com os nomes da CaioSystem.
-- ATENÇÃO: apaga também as tabelas da CaioSystem e os dados delas, se existirem.
-- Não remove usuários do Auth nem arquivos já enviados ao Storage.
-- Depois de rodar este script, rode o schema.sql inteiro e depois o seed.sql.
-- =====================================================================

-- Gatilhos no Auth
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists on_auth_user_updated on auth.users;

-- Tabelas (se existirem)
drop table if exists
  public.activity_logs, public.attachments, public.testimonials, public.portfolio_images, public.portfolio,
  public.notifications, public.messages, public.project_updates, public.project_tasks, public.project_stages,
  public.projects, public.proposal_events, public.proposal_items, public.proposals, public.lead_interactions,
  public.lead_status_history, public.leads, public.services, public.clients, public.rate_limits, public.profiles
  cascade;

-- Funções da CaioSystem (qualquer assinatura)
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in (
         'admin_dashboard_stats','attachments_after_insert','attachments_before_insert','can_upload_lead_file',
         'check_rate_limit','client_list_requests','current_client_id','handle_new_user','handle_user_updated',
         'is_admin','is_staff','is_system_context','leads_after_change','leads_before_insert','link_user_to_client',
         'log_activity','mark_messages_read','mark_notifications_read','mark_proposal_viewed','messages_after_insert',
         'messages_before_insert','notify_client','notify_staff','portfolio_before_write','project_updates_after_insert',
         'projects_after_change','projects_before_write','proposal_items_guard_and_total','proposal_items_recalc',
         'proposals_after_change','proposals_before_write','protect_profile','register_lead_attachment',
         'request_ip_hash','respond_proposal','set_updated_at','stages_before_write','submit_lead','track_lead',
         'trg_log_changes')
  loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
end;
$$;

-- Tipos e sequências
drop type if exists public.user_role, public.lead_status, public.lead_priority, public.proposal_status,
  public.project_status, public.stage_status, public.task_status, public.interaction_type cascade;
drop sequence if exists public.lead_protocol_seq, public.proposal_number_seq;

-- Políticas do Storage criadas pela CaioSystem (os buckets são mantidos e atualizados pelo schema.sql)
drop policy if exists "public-assets: leitura pública" on storage.objects;
drop policy if exists "public-assets: equipe envia" on storage.objects;
drop policy if exists "public-assets: equipe atualiza" on storage.objects;
drop policy if exists "public-assets: equipe exclui" on storage.objects;
drop policy if exists "lead-attachments: envio com token" on storage.objects;
drop policy if exists "lead-attachments: equipe lê" on storage.objects;
drop policy if exists "lead-attachments: equipe exclui" on storage.objects;
drop policy if exists "project-files: equipe gerencia" on storage.objects;
drop policy if exists "project-files: cliente lê os seus" on storage.objects;
drop policy if exists "project-files: cliente envia na pasta uploads" on storage.objects;

select 'Limpeza concluída. Agora rode o schema.sql inteiro.' as resultado;
