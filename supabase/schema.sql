-- ============================================================================
-- Schema do banco de dados para o app Lista de Compras (Supabase / PostgreSQL)
-- Execute este script no SQL Editor do seu projeto no Supabase.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Tabela de listas de compras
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
-- 2. Tabela de itens de cada lista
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
-- 3. Índices para consultas mensais e histórico futuro de preços
-- ----------------------------------------------------------------------------
create index if not exists idx_shopping_lists_user_criada
  on public.shopping_lists (user_id, criada desc);

create index if not exists idx_shopping_items_list_id
  on public.shopping_items (list_id);

create index if not exists idx_shopping_items_user_nome
  on public.shopping_items (user_id, lower(nome));

-- ----------------------------------------------------------------------------
-- 4. Trigger automático para updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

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

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (RLS) - cada usuário acessa apenas seus próprios dados
-- ----------------------------------------------------------------------------
alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;

-- Políticas para shopping_lists
drop policy if exists "lists_select_own" on public.shopping_lists;
create policy "lists_select_own"
  on public.shopping_lists for select
  using (auth.uid() = user_id);

drop policy if exists "lists_insert_own" on public.shopping_lists;
create policy "lists_insert_own"
  on public.shopping_lists for insert
  with check (auth.uid() = user_id);

drop policy if exists "lists_update_own" on public.shopping_lists;
create policy "lists_update_own"
  on public.shopping_lists for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "lists_delete_own" on public.shopping_lists;
create policy "lists_delete_own"
  on public.shopping_lists for delete
  using (auth.uid() = user_id);

-- Políticas para shopping_items
drop policy if exists "items_select_own" on public.shopping_items;
create policy "items_select_own"
  on public.shopping_items for select
  using (auth.uid() = user_id);

drop policy if exists "items_insert_own" on public.shopping_items;
create policy "items_insert_own"
  on public.shopping_items for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.shopping_lists l
      where l.id = list_id and l.user_id = auth.uid()
    )
  );

drop policy if exists "items_update_own" on public.shopping_items;
create policy "items_update_own"
  on public.shopping_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "items_delete_own" on public.shopping_items;
create policy "items_delete_own"
  on public.shopping_items for delete
  using (auth.uid() = user_id);
