-- ============================================================================
-- Schema do banco de dados para o app Lista de Compras (Supabase / PostgreSQL)
-- Suporta perfis, listas individuais, compartilhamento por link e Realtime.
-- Execute este script no SQL Editor do seu projeto no Supabase.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Tabela de perfis de usuários (sincronizada automaticamente com auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. Tabela de listas de compras
-- ----------------------------------------------------------------------------
create table if not exists public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) > 0),
  src text not null default '',
  criada timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Tabela de itens de cada lista
-- ----------------------------------------------------------------------------
create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) > 0),
  cat text,
  qtd numeric(10, 3) not null default 1 check (qtd > 0),
  un text,
  marca text,
  valor numeric(10, 2) check (valor is null or valor >= 0),
  max numeric(10, 2) check (max is null or max >= 0),
  obs text,
  ok boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Tabela de membros das listas compartilhadas
-- ----------------------------------------------------------------------------
create table if not exists public.list_members (
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor')),
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 5. Tabela de links de convite para compartilhamento
-- ----------------------------------------------------------------------------
create table if not exists public.list_invites (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(16), 'hex'),
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 6. Índices para perfis, consultas mensais, compartilhamento e histórico
-- ----------------------------------------------------------------------------
create index if not exists idx_profiles_email
  on public.profiles (lower(email));

create index if not exists idx_shopping_lists_user_criada
  on public.shopping_lists (user_id, criada desc);

create index if not exists idx_shopping_items_list_id
  on public.shopping_items (list_id);

create index if not exists idx_shopping_items_user_nome
  on public.shopping_items (user_id, lower(nome));

create index if not exists idx_list_members_user_id
  on public.list_members (user_id);

create index if not exists idx_list_invites_list_id
  on public.list_invites (list_id);

-- ----------------------------------------------------------------------------
-- 7. Triggers automáticos (updated_at, perfil no signup, dono em list_members)
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_shopping_lists_updated_at on public.shopping_lists;
create trigger trg_shopping_lists_updated_at
  before update on public.shopping_lists
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_shopping_items_updated_at on public.shopping_items;
create trigger trg_shopping_items_updated_at
  before update on public.shopping_items
  for each row
  execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  derived_name text;
begin
  derived_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    derived_name,
    coalesce(new.email, ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'avatar_url', '')), '')
  )
  on conflict (id) do update
  set
    email = excluded.email,
    full_name = case
      when excluded.full_name <> '' then excluded.full_name
      else public.profiles.full_name
    end,
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

create or replace function public.handle_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
    set email = coalesce(new.email, '')
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  execute function public.handle_user_email_updated();

create or replace function public.handle_new_list_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.list_members (list_id, user_id, role)
  values (new.id, new.user_id, 'owner')
  on conflict (list_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_shopping_list_created on public.shopping_lists;
create trigger on_shopping_list_created
  after insert on public.shopping_lists
  for each row
  execute function public.handle_new_list_owner();

-- Backfill para usuários e listas já existentes
insert into public.profiles (id, full_name, email, avatar_url)
select
  u.id,
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(u.email, ''), '@', 1)
  ),
  coalesce(u.email, ''),
  nullif(trim(coalesce(u.raw_user_meta_data ->> 'avatar_url', '')), '')
from auth.users u
on conflict (id) do nothing;

insert into public.list_members (list_id, user_id, role)
select l.id, l.user_id, 'owner'
from public.shopping_lists l
on conflict (list_id, user_id) do nothing;

-- ----------------------------------------------------------------------------
-- 8. Funções auxiliares de permissão e convite (SECURITY DEFINER)
-- ----------------------------------------------------------------------------
create or replace function public.is_list_owner(target_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shopping_lists l
    where l.id = target_list_id
      and l.user_id = auth.uid()
  );
$$;

create or replace function public.is_list_member(target_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.list_members m
    where m.list_id = target_list_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.can_access_list(target_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shopping_lists l
    where l.id = target_list_id
      and l.user_id = auth.uid()
  )
  or public.is_list_member(target_list_id);
$$;

create or replace function public.shares_list_with(other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.list_members m1
    join public.list_members m2 on m1.list_id = m2.list_id
    where m1.user_id = auth.uid()
      and m2.user_id = other_user_id
  );
$$;

create or replace function public.get_shared_member_profiles(target_user_ids uuid[])
returns table (
  id uuid,
  full_name text,
  avatar_url text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    coalesce(nullif(trim(p.full_name), ''), 'Participante') as full_name,
    p.avatar_url
  from public.profiles p
  where auth.uid() is not null
    and p.id = any(target_user_ids)
    and (p.id = auth.uid() or public.shares_list_with(p.id));
$$;

create or replace function public.get_invite_preview(invite_token text)
returns table (
  list_id uuid,
  list_name text,
  owner_name text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    l.id as list_id,
    l.nome as list_name,
    coalesce(nullif(trim(p.full_name), ''), 'Usuário') as owner_name
  from public.list_invites i
  join public.shopping_lists l on l.id = i.list_id
  left join public.profiles p on p.id = l.user_id
  where i.token = trim(invite_token)
    and i.revoked_at is null
    and (i.expires_at is null or i.expires_at > now())
  limit 1;
$$;

create or replace function public.accept_list_invite(invite_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  target_list_id uuid;
begin
  if auth.uid() is null then
    raise exception 'É necessário estar autenticado para aceitar um convite.';
  end if;

  select i.list_id
  into target_list_id
  from public.list_invites i
  where i.token = trim(invite_token)
    and i.revoked_at is null
    and (i.expires_at is null or i.expires_at > now())
  limit 1;

  if target_list_id is null then
    raise exception 'Convite inválido ou expirado.';
  end if;

  insert into public.list_members (list_id, user_id, role)
  values (target_list_id, auth.uid(), 'editor')
  on conflict (list_id, user_id) do nothing;

  return target_list_id;
end;
$$;

revoke execute on function public.accept_list_invite(text), public.get_invite_preview(text), public.get_shared_member_profiles(uuid[]) from anon;
grant execute on function public.accept_list_invite(text), public.get_invite_preview(text), public.get_shared_member_profiles(uuid[]) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. Row Level Security (RLS) - isolamento + compartilhamento controlado
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;
alter table public.list_members enable row level security;
alter table public.list_invites enable row level security;

-- Bloqueia explicitamente acesso anônimo às tabelas da aplicação e garante privilégios ao autenticado
revoke all on public.profiles, public.shopping_lists, public.shopping_items, public.list_members, public.list_invites from anon;
grant select, insert, update, delete on public.profiles, public.shopping_lists, public.shopping_items, public.list_members, public.list_invites to authenticated;

-- Políticas para profiles (apenas o próprio usuário acessa sua linha, protegendo o e-mail;
-- nomes/avatares de participantes compartilhados vêm exclusivamente da RPC get_shared_member_profiles)
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_own_or_shared" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- Políticas para shopping_lists
drop policy if exists "lists_select_own" on public.shopping_lists;
drop policy if exists "lists_select_accessible" on public.shopping_lists;
create policy "lists_select_accessible"
  on public.shopping_lists for select
  to authenticated
  using (auth.uid() = user_id or public.is_list_member(id));

drop policy if exists "lists_insert_own" on public.shopping_lists;
create policy "lists_insert_own"
  on public.shopping_lists for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "lists_update_own" on public.shopping_lists;
create policy "lists_update_own"
  on public.shopping_lists for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "lists_delete_own" on public.shopping_lists;
create policy "lists_delete_own"
  on public.shopping_lists for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas para shopping_items (dono e membros editores colaboram em tempo real)
drop policy if exists "items_select_own" on public.shopping_items;
drop policy if exists "items_select_accessible" on public.shopping_items;
create policy "items_select_accessible"
  on public.shopping_items for select
  to authenticated
  using (public.can_access_list(list_id));

drop policy if exists "items_insert_own" on public.shopping_items;
drop policy if exists "items_insert_accessible" on public.shopping_items;
create policy "items_insert_accessible"
  on public.shopping_items for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.can_access_list(list_id)
  );

drop policy if exists "items_update_own" on public.shopping_items;
drop policy if exists "items_update_accessible" on public.shopping_items;
create policy "items_update_accessible"
  on public.shopping_items for update
  to authenticated
  using (public.can_access_list(list_id))
  with check (public.can_access_list(list_id));

drop policy if exists "items_delete_own" on public.shopping_items;
drop policy if exists "items_delete_accessible" on public.shopping_items;
create policy "items_delete_accessible"
  on public.shopping_items for delete
  to authenticated
  using (public.can_access_list(list_id));

-- Políticas para list_members
drop policy if exists "members_select_accessible" on public.list_members;
create policy "members_select_accessible"
  on public.list_members for select
  to authenticated
  using (auth.uid() = user_id or public.can_access_list(list_id));

drop policy if exists "members_insert_owner" on public.list_members;
create policy "members_insert_owner"
  on public.list_members for insert
  to authenticated
  with check (public.is_list_owner(list_id));

drop policy if exists "members_delete_self_or_owner" on public.list_members;
create policy "members_delete_self_or_owner"
  on public.list_members for delete
  to authenticated
  using (
    role <> 'owner'
    and (auth.uid() = user_id or public.is_list_owner(list_id))
  );

-- Políticas para list_invites (participantes podem ver/compartilhar o link; só o dono revoga)
drop policy if exists "invites_select_owner" on public.list_invites;
drop policy if exists "invites_select_accessible" on public.list_invites;
create policy "invites_select_accessible"
  on public.list_invites for select
  to authenticated
  using (public.can_access_list(list_id));

drop policy if exists "invites_insert_owner" on public.list_invites;
drop policy if exists "invites_insert_accessible" on public.list_invites;
create policy "invites_insert_accessible"
  on public.list_invites for insert
  to authenticated
  with check (public.can_access_list(list_id) and auth.uid() = created_by);

drop policy if exists "invites_update_owner" on public.list_invites;
create policy "invites_update_owner"
  on public.list_invites for update
  to authenticated
  using (public.is_list_owner(list_id))
  with check (public.is_list_owner(list_id));

drop policy if exists "invites_delete_owner" on public.list_invites;
create policy "invites_delete_owner"
  on public.list_invites for delete
  to authenticated
  using (public.is_list_owner(list_id));

-- ----------------------------------------------------------------------------
-- 10. Publicação Supabase Realtime (sincronização ao vivo entre usuários)
-- ----------------------------------------------------------------------------
alter table public.shopping_lists replica identity full;
alter table public.shopping_items replica identity full;
alter table public.list_members replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'shopping_lists'
  ) then
    alter publication supabase_realtime add table public.shopping_lists;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'shopping_items'
  ) then
    alter publication supabase_realtime add table public.shopping_items;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'list_members'
  ) then
    alter publication supabase_realtime add table public.list_members;
  end if;
end
$$;
