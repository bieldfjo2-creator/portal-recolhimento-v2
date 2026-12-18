-- =====================================================================
-- Portal de Recolhimento - schema, RLS, RPCs e storage
-- Rodar no SQL Editor do Supabase (uma vez). Idempotente onde possivel.
-- =====================================================================


-- ---------- tipos ----------
do $$ begin
  create type status_solicitacao as enum
    ('pendente','em_analise','aprovada','programada','concluida','rejeitada');
exception when duplicate_object then null; end $$;

-- ---------- usuarios administrativos ----------
create table if not exists admin_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  nome       text not null check (length(trim(nome)) between 2 and 120),
  ativo      boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_users where user_id = auth.uid() and ativo);
$$;

-- ---------- solicitacoes ----------
create sequence if not exists protocolo_seq;

create table if not exists solicitacoes (
  id                 uuid primary key,
  protocolo          text not null unique,
  filial             text not null check (length(trim(filial)) between 2 and 120),
  regional_nome      text not null check (length(trim(regional_nome)) between 3 and 120),
  data_solicitacao   date not null default (now() at time zone 'America/Sao_Paulo')::date,
  local_armazenamento text check (length(local_armazenamento) <= 300),
  estado_montagem    text check (estado_montagem in ('montado','desmontado','misto')),
  precisa_ajudante   boolean,
  dificuldade_acesso text check (length(dificuldade_acesso) <= 600),
  volume_estimado    text check (length(volume_estimado) <= 80),
  prioridade         text not null default 'normal' check (prioridade in ('normal','urgente')),
  observacoes        text check (length(observacoes) <= 2000),
  status             status_solicitacao not null default 'pendente',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists solicitacoes_status_idx   on solicitacoes (status);
create index if not exists solicitacoes_created_idx  on solicitacoes (created_at desc);
create index if not exists solicitacoes_filial_idx   on solicitacoes (lower(filial));

-- ---------- itens ----------
create table if not exists itens_solicitacao (
  id              uuid primary key default gen_random_uuid(),
  solicitacao_id  uuid not null references solicitacoes(id) on delete cascade,
  categoria       text not null check (categoria in (
    'Letreiro / Fachada','Drywall','Ferragens','Prateleiras','Gôndolas',
    'Latas de tinta','Materiais de obra','Mobiliário','Equipamentos',
    'Portas e divisórias','Outros')),
  descricao       text not null check (length(trim(descricao)) between 3 and 600),
  quantidade      numeric(12,2) not null check (quantidade > 0 and quantidade < 1000000),
  unidade         text not null check (unidade in ('un','m','m²','m³','kg','lata','peça','caixa','pallet')),
  dimensoes       text check (length(dimensoes) <= 120),
  estado_conservacao text check (estado_conservacao in ('bom','regular','ruim','sucata')),
  observacoes     text check (length(observacoes) <= 600)
);
create index if not exists itens_solic_idx on itens_solicitacao (solicitacao_id);
create index if not exists itens_cat_idx   on itens_solicitacao (categoria);

-- ---------- anexos (fotos) ----------
create table if not exists anexos (
  id             uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null references solicitacoes(id) on delete cascade,
  storage_path   text not null unique,
  nome_original  text,
  tamanho_bytes  integer,
  mime_type      text,
  created_at     timestamptz not null default now()
);
create index if not exists anexos_solic_idx on anexos (solicitacao_id);

-- ---------- historico e notas internas ----------
create table if not exists historico_status (
  id             bigint generated always as identity primary key,
  solicitacao_id uuid not null references solicitacoes(id) on delete cascade,
  status_anterior status_solicitacao,
  status_novo    status_solicitacao not null,
  usuario_id     uuid,
  usuario_nome   text not null,
  observacao     text check (length(observacao) <= 1000),
  created_at     timestamptz not null default now()
);
create index if not exists hist_solic_idx on historico_status (solicitacao_id, created_at);

create table if not exists notas_internas (
  id             bigint generated always as identity primary key,
  solicitacao_id uuid not null references solicitacoes(id) on delete cascade,
  autor_id       uuid not null,
  autor_nome     text not null,
  texto          text not null check (length(trim(texto)) between 1 and 2000),
  created_at     timestamptz not null default now()
);
create index if not exists notas_solic_idx on notas_internas (solicitacao_id, created_at);

-- ---------- controle de spam ----------
create table if not exists envios_log (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);
create index if not exists envios_log_idx on envios_log (ip_hash, created_at);

-- =====================================================================
-- Permissoes: nada de acesso direto para anon. Admin le via RLS.
-- =====================================================================
revoke all on admin_users, solicitacoes, itens_solicitacao, anexos,
              historico_status, notas_internas, envios_log from anon, authenticated;
grant select on solicitacoes, itens_solicitacao, anexos, historico_status,
                notas_internas, admin_users to authenticated;
grant insert on notas_internas to authenticated;

alter table admin_users        enable row level security;
alter table solicitacoes       enable row level security;
alter table itens_solicitacao  enable row level security;
alter table anexos             enable row level security;
alter table historico_status   enable row level security;
alter table notas_internas     enable row level security;
alter table envios_log         enable row level security;   -- sem policies: ninguem le

drop policy if exists admin_self_read on admin_users;
create policy admin_self_read on admin_users for select to authenticated
  using (user_id = auth.uid());

drop policy if exists adm_read on solicitacoes;
create policy adm_read on solicitacoes for select to authenticated using (is_admin());
drop policy if exists adm_read on itens_solicitacao;
create policy adm_read on itens_solicitacao for select to authenticated using (is_admin());
drop policy if exists adm_read on anexos;
create policy adm_read on anexos for select to authenticated using (is_admin());
drop policy if exists adm_read on historico_status;
create policy adm_read on historico_status for select to authenticated using (is_admin());
drop policy if exists adm_read on notas_internas;
create policy adm_read on notas_internas for select to authenticated using (is_admin());
drop policy if exists adm_insert on notas_internas;
create policy adm_insert on notas_internas for insert to authenticated
  with check (is_admin() and autor_id = auth.uid());

-- =====================================================================
-- RPC publica: enviar solicitacao
-- =====================================================================
create or replace function enviar_solicitacao(payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id        uuid;
  v_protocolo text;
  v_ip        text;
  v_hash      text;
  v_item      jsonb;
  v_foto      jsonb;
  v_n_itens   int;
  v_n_fotos   int;
  v_now       timestamptz := now();
  v_filial    text := trim(coalesce(payload->>'filial',''));
  v_regional  text := trim(coalesce(payload->>'regional_nome',''));
begin
  -- honeypot e tempo minimo de preenchimento (bots)
  if coalesce(payload->>'website','') <> '' then
    raise exception 'Envio recusado.' using errcode = 'P0001';
  end if;
  if coalesce((payload->>'tempo_ms')::bigint, 0) < 5000 then
    raise exception 'Envio muito rápido. Revise os dados e tente novamente.' using errcode = 'P0001';
  end if;

  -- limites por origem
  -- cf-connecting-ip e definido pelo proxy do Supabase; o x-forwarded-for pode vir
  -- forjado pelo cliente no primeiro item, entao usamos o ultimo como reserva.
  v_ip := coalesce(
            nullif(current_setting('request.headers', true)::jsonb->>'cf-connecting-ip',''),
            (regexp_split_to_array(coalesce(current_setting('request.headers', true)::jsonb->>'x-forwarded-for','desconhecido'), '\s*,\s*'))[
               array_length(regexp_split_to_array(coalesce(current_setting('request.headers', true)::jsonb->>'x-forwarded-for','desconhecido'), '\s*,\s*'),1)]);
  v_hash := encode(sha256(convert_to(trim(v_ip) || ':recolhimento', 'UTF8')), 'hex');
  delete from envios_log where created_at < v_now - interval '2 days';
  if (select count(*) from envios_log where ip_hash = v_hash and created_at > v_now - interval '1 hour') >= 8 then
    raise exception 'Muitos envios em pouco tempo. Aguarde um pouco e tente de novo.' using errcode = 'P0001';
  end if;
  if (select count(*) from envios_log where created_at > v_now - interval '1 hour') >= 300 then
    raise exception 'O portal está com muitos envios agora. Tente novamente em alguns minutos.' using errcode = 'P0001';
  end if;

  -- obrigatorios
  if length(v_filial) < 2 then raise exception 'Informe a filial solicitante.' using errcode='P0001'; end if;
  if length(v_regional) < 3 then raise exception 'Informe o nome completo do regional.' using errcode='P0001'; end if;
  if jsonb_typeof(payload->'itens') <> 'array' then
    raise exception 'Adicione ao menos um material.' using errcode='P0001'; end if;
  v_n_itens := jsonb_array_length(payload->'itens');
  if v_n_itens < 1 then raise exception 'Adicione ao menos um material.' using errcode='P0001'; end if;
  if v_n_itens > 30 then raise exception 'Máximo de 30 materiais por solicitação.' using errcode='P0001'; end if;

  v_id := (payload->>'id')::uuid;
  v_protocolo := 'RC-' || to_char(v_now at time zone 'America/Sao_Paulo','YYYY') || '-' ||
                 lpad(nextval('protocolo_seq')::text, 5, '0');

  insert into solicitacoes (id, protocolo, filial, regional_nome, local_armazenamento,
      estado_montagem, precisa_ajudante, dificuldade_acesso, volume_estimado, prioridade, observacoes)
  values (v_id, v_protocolo, v_filial, v_regional,
      nullif(trim(payload->>'local_armazenamento'),''),
      nullif(payload->>'estado_montagem',''),
      case payload->>'precisa_ajudante' when 'true' then true when 'false' then false else null end,
      nullif(trim(payload->>'dificuldade_acesso'),''),
      nullif(trim(payload->>'volume_estimado'),''),
      coalesce(nullif(payload->>'prioridade',''),'normal'),
      nullif(trim(payload->>'observacoes'),''));

  for v_item in select * from jsonb_array_elements(payload->'itens') loop
    insert into itens_solicitacao (solicitacao_id, categoria, descricao, quantidade, unidade,
        dimensoes, estado_conservacao, observacoes)
    values (v_id, v_item->>'categoria', trim(coalesce(v_item->>'descricao','')),
        (v_item->>'quantidade')::numeric, v_item->>'unidade',
        nullif(trim(v_item->>'dimensoes'),''), nullif(v_item->>'estado_conservacao',''),
        nullif(trim(v_item->>'observacoes'),''));
  end loop;

  -- fotos: precisam existir no bucket, dentro da pasta da propria solicitacao
  v_n_fotos := coalesce(jsonb_array_length(payload->'fotos'), 0);
  if v_n_fotos > 12 then raise exception 'Máximo de 12 fotos por solicitação.' using errcode='P0001'; end if;
  if v_n_fotos > 0 then
    for v_foto in select * from jsonb_array_elements(payload->'fotos') loop
      if (v_foto->>'path') not like v_id::text || '/%' then
        raise exception 'Foto inválida.' using errcode='P0001'; end if;
      if not exists (select 1 from storage.objects where bucket_id = 'anexos' and name = v_foto->>'path') then
        raise exception 'Uma das fotos não foi enviada por completo. Tente anexá-la de novo.' using errcode='P0001'; end if;
      insert into anexos (solicitacao_id, storage_path, nome_original, tamanho_bytes, mime_type)
      values (v_id, v_foto->>'path', left(v_foto->>'nome',150),
              nullif(v_foto->>'tamanho','')::int, left(v_foto->>'mime',60));
    end loop;
  end if;

  insert into historico_status (solicitacao_id, status_anterior, status_novo, usuario_nome, observacao)
  values (v_id, null, 'pendente', 'Regional: ' || v_regional, 'Solicitação recebida');
  insert into envios_log (ip_hash) values (v_hash);

  return jsonb_build_object('protocolo', v_protocolo, 'recebido_em', v_now);
exception
  when check_violation or invalid_text_representation or numeric_value_out_of_range or not_null_violation then
    raise exception 'Alguns dados estão inválidos. Revise os campos e tente novamente.' using errcode='P0001';
end $$;

revoke all on function enviar_solicitacao(jsonb) from public;
grant execute on function enviar_solicitacao(jsonb) to anon, authenticated;

-- =====================================================================
-- RPCs administrativas
-- =====================================================================
create or replace function alterar_status(p_id uuid, p_status status_solicitacao, p_obs text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_atual status_solicitacao; v_nome text;
begin
  if not is_admin() then raise exception 'Acesso negado.' using errcode='42501'; end if;
  select status into v_atual from solicitacoes where id = p_id for update;
  if not found then raise exception 'Solicitação não encontrada.' using errcode='P0001'; end if;
  if v_atual = p_status then raise exception 'A solicitação já está com esse status.' using errcode='P0001'; end if;
  if p_status = 'rejeitada' and length(trim(coalesce(p_obs,''))) < 3 then
    raise exception 'Informe o motivo da rejeição.' using errcode='P0001'; end if;
  select nome into v_nome from admin_users where user_id = auth.uid();
  update solicitacoes set status = p_status, updated_at = now() where id = p_id;
  insert into historico_status (solicitacao_id, status_anterior, status_novo, usuario_id, usuario_nome, observacao)
  values (p_id, v_atual, p_status, auth.uid(), v_nome, nullif(trim(coalesce(p_obs,'')),''));
end $$;
revoke all on function alterar_status(uuid, status_solicitacao, text) from public, anon;
grant execute on function alterar_status(uuid, status_solicitacao, text) to authenticated;

create or replace function adicionar_nota(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare v_nome text;
begin
  if not is_admin() then raise exception 'Acesso negado.' using errcode='42501'; end if;
  select nome into v_nome from admin_users where user_id = auth.uid();
  insert into notas_internas (solicitacao_id, autor_id, autor_nome, texto)
  values (p_id, auth.uid(), v_nome, p_texto);
end $$;
revoke all on function adicionar_nota(uuid, text) from public, anon;
grant execute on function adicionar_nota(uuid, text) to authenticated;

create or replace function contagem_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when is_admin() then
    (select jsonb_build_object(
       'total', count(*),
       'pendente',   count(*) filter (where status='pendente'),
       'em_analise', count(*) filter (where status='em_analise'),
       'aprovada',   count(*) filter (where status='aprovada'),
       'programada', count(*) filter (where status='programada'),
       'concluida',  count(*) filter (where status='concluida'),
       'rejeitada',  count(*) filter (where status='rejeitada')) from solicitacoes)
  else null end;
$$;
revoke all on function contagem_status() from public, anon;
grant execute on function contagem_status() to authenticated;


-- lista paginada com filtros (uma chamada, testavel direto no banco)
create or replace function listar_solicitacoes(p_filtros jsonb default '{}', p_limit int default 25, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := nullif(trim(coalesce(p_filtros->>'q','')),'');
  v_fil text := nullif(trim(coalesce(p_filtros->>'filial','')),'');
  v_reg text := nullif(trim(coalesce(p_filtros->>'regional','')),'');
  v_mat text := nullif(p_filtros->>'material','');
  v_sta text := nullif(p_filtros->>'status','');
  v_de  timestamptz := (nullif(p_filtros->>'de','')::date)::timestamp at time zone 'America/Sao_Paulo';
  v_ate timestamptz := ((nullif(p_filtros->>'ate','')::date + 1)::timestamp at time zone 'America/Sao_Paulo');
  v_total int; v_rows jsonb;
begin
  if not is_admin() then raise exception 'Acesso negado.' using errcode='42501'; end if;
  p_limit := least(greatest(p_limit,1),100); p_offset := greatest(p_offset,0);
  with f as (
    select s.* from solicitacoes s
    where (v_sta is null or s.status::text = v_sta)
      and (v_q is null or s.protocolo ilike '%'||v_q||'%' or s.filial ilike '%'||v_q||'%' or s.regional_nome ilike '%'||v_q||'%')
      and (v_fil is null or s.filial ilike '%'||v_fil||'%')
      and (v_reg is null or s.regional_nome ilike '%'||v_reg||'%')
      and (v_de is null or s.created_at >= v_de)
      and (v_ate is null or s.created_at < v_ate)
      and (v_mat is null or exists (select 1 from itens_solicitacao i where i.solicitacao_id = s.id and i.categoria = v_mat))
  )
  select (select count(*) from f),
         coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]')
    into v_total, v_rows
  from (select f.id, f.protocolo, f.filial, f.regional_nome, f.created_at, f.prioridade, f.status,
               (select coalesce(array_agg(distinct i.categoria order by i.categoria), '{}') from itens_solicitacao i where i.solicitacao_id = f.id) as materiais
        from f order by f.created_at desc limit p_limit offset p_offset) r;
  return jsonb_build_object('total', v_total, 'rows', v_rows);
end $$;
revoke all on function listar_solicitacoes(jsonb,int,int) from public, anon;
grant execute on function listar_solicitacoes(jsonb,int,int) to authenticated;

revoke all on function is_admin() from public, anon;
grant execute on function is_admin() to authenticated;

-- =====================================================================
-- Storage: bucket privado "anexos"
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos','anexos', false, 6291456, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 6291456,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- formulario publico: so grava, na pasta <uuid>/<arquivo>; nao lista nem le
drop policy if exists anexos_anon_insert on storage.objects;
create policy anexos_anon_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'anexos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,80}$');

drop policy if exists anexos_admin_read on storage.objects;
create policy anexos_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and is_admin());
-- Permite ao admin excluir uma solicitacao pelo painel (com as fotos). Pode rodar mais de uma vez.
create or replace function excluir_solicitacao(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Acesso negado.' using errcode='42501'; end if;
  -- itens, anexos, historico e notas saem junto (on delete cascade)
  delete from solicitacoes where id = p_id;
  if not found then raise exception 'Solicitação não encontrada.' using errcode='P0001'; end if;
end $$;
revoke all on function excluir_solicitacao(uuid) from public, anon;
grant execute on function excluir_solicitacao(uuid) to authenticated;

-- o admin pode apagar os arquivos de foto (o painel apaga as fotos antes de excluir o registro)
drop policy if exists anexos_admin_delete on storage.objects;
create policy anexos_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and is_admin());
