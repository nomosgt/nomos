-- v28 · Status do cliente editável: adiciona "em_analise" e "suspenso"
-- (mantém os antigos válidos — nenhuma linha existente quebra).
alter table public.client_profiles drop constraint if exists client_profiles_status_check;
alter table public.client_profiles add constraint client_profiles_status_check
  check (status in ('em_analise', 'ativo', 'pausado', 'suspenso', 'finalizado', 'inadimplente'));
