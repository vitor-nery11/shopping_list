import { supabase } from '../lib/supabase';
import type {
  ListMember,
  ListMemberRole,
  ShoppingItem,
  ShoppingList,
} from '../types/shopping';
import { isUuid, uid } from '../utils/format';

export interface ShoppingItemRowDB {
  id: string;
  list_id: string;
  user_id: string;
  nome: string;
  cat: string | null;
  qtd: number | string;
  un: string | null;
  marca: string | null;
  valor: number | string | null;
  max: number | string | null;
  obs: string | null;
  ok: boolean;
  created_at?: string;
}

interface ListMemberRowDB {
  list_id: string;
  user_id: string;
  role: ListMemberRole;
}

interface ProfileRowDB {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
}

interface ShoppingListRowDB {
  id: string;
  user_id: string;
  nome: string;
  src: string;
  criada: string;
  shopping_items?: ShoppingItemRowDB[];
  list_members?: ListMemberRowDB[];
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase não configurado no arquivo .env.');
  }
  return supabase;
}

function toNumberOrNull(value: number | string | null | undefined): number | null {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function mapItemFromDB(row: ShoppingItemRowDB): ShoppingItem {
  return {
    id: row.id,
    nome: row.nome,
    cat: row.cat,
    qtd: toNumberOrNull(row.qtd) || 1,
    un: row.un,
    marca: row.marca,
    valor: toNumberOrNull(row.valor),
    max: toNumberOrNull(row.max),
    obs: row.obs,
    ok: Boolean(row.ok),
  };
}

function mapListFromDB(
  row: ShoppingListRowDB,
  profilesById: Map<string, ProfileRowDB>
): ShoppingList {
  const items = Array.isArray(row.shopping_items)
    ? row.shopping_items
        .slice()
        .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))
        .map(mapItemFromDB)
    : [];

  const rawMembers = Array.isArray(row.list_members) ? row.list_members : [];
  const members: ListMember[] = rawMembers.map((member) => {
    const profile = profilesById.get(member.user_id);
    const email = profile?.email || '';
    const fallbackName = email ? email.split('@')[0] : 'Participante';
    return {
      userId: member.user_id,
      role: member.role === 'owner' ? 'owner' : 'editor',
      fullName: profile?.full_name?.trim() || fallbackName,
      email,
      avatarUrl: profile?.avatar_url ?? null,
    };
  });

  // Garante dono primeiro na lista de membros
  members.sort((a, b) => {
    if (a.role === 'owner' && b.role !== 'owner') return -1;
    if (a.role !== 'owner' && b.role === 'owner') return 1;
    return a.fullName.localeCompare(b.fullName, 'pt-BR');
  });

  return {
    id: row.id,
    nome: row.nome,
    src: row.src || '',
    criada: row.criada,
    itens: items,
    ownerId: row.user_id,
    members,
  };
}

export async function fetchUserLists(): Promise<ShoppingList[]> {
  const client = requireClient();

  // Sem filtro fixo de user_id: o RLS retorna listas próprias + compartilhadas
  const { data, error } = await client
    .from('shopping_lists')
    .select(
      'id, user_id, nome, src, criada, shopping_items(id, list_id, user_id, nome, cat, qtd, un, marca, valor, max, obs, ok, created_at), list_members(list_id, user_id, role)'
    )
    .order('criada', { ascending: false });

  if (error) throw error;

  const rows = (data || []) as unknown as ShoppingListRowDB[];

  const memberIds = new Set<string>();
  rows.forEach((row) => {
    memberIds.add(row.user_id);
    row.list_members?.forEach((m) => memberIds.add(m.user_id));
  });

  const profilesById = new Map<string, ProfileRowDB>();
  if (memberIds.size > 0) {
    const { data: profiles } = await client
      .from('profiles')
      .select('id, full_name, email, avatar_url')
      .in('id', Array.from(memberIds));

    if (Array.isArray(profiles)) {
      (profiles as ProfileRowDB[]).forEach((p) => {
        profilesById.set(p.id, p);
      });
    }
  }

  return rows.map((row) => mapListFromDB(row, profilesById));
}

export async function insertListsWithItems(
  userId: string,
  lists: ShoppingList[]
): Promise<ShoppingList[]> {
  if (lists.length === 0) return [];
  const client = requireClient();

  // Garante UUIDs válidos (útil ao importar listas legadas do localStorage)
  const normalized = lists.map((list) => {
    const listId = isUuid(list.id) ? list.id : uid();
    return {
      ...list,
      id: listId,
      ownerId: list.ownerId || userId,
      itens: list.itens.map((item) => ({
        ...item,
        id: isUuid(item.id) ? item.id : uid(),
      })),
    };
  });

  const listRows = normalized.map((list) => ({
    id: list.id,
    user_id: userId,
    nome: list.nome,
    src: list.src || '',
    criada: list.criada,
  }));

  const { error: listsError } = await client
    .from('shopping_lists')
    .upsert(listRows, { onConflict: 'id' });
  if (listsError) throw listsError;

  const itemRows = normalized.flatMap((list) =>
    list.itens.map((item) => ({
      id: item.id,
      list_id: list.id,
      user_id: userId,
      nome: item.nome,
      cat: item.cat,
      qtd: item.qtd,
      un: item.un,
      marca: item.marca,
      valor: item.valor,
      max: item.max,
      obs: item.obs,
      ok: item.ok,
    }))
  );

  if (itemRows.length > 0) {
    const { error: itemsError } = await client
      .from('shopping_items')
      .upsert(itemRows, { onConflict: 'id' });
    if (itemsError) throw itemsError;
  }

  return normalized;
}

export async function updateListNameInDB(listId: string, nome: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('shopping_lists')
    .update({ nome })
    .eq('id', listId);
  if (error) throw error;
}

export async function deleteListInDB(listId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('shopping_lists').delete().eq('id', listId);
  if (error) throw error;
}

export async function insertItemInDB(
  userId: string,
  listId: string,
  item: ShoppingItem
): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('shopping_items').upsert(
    {
      id: item.id,
      list_id: listId,
      user_id: userId,
      nome: item.nome,
      cat: item.cat,
      qtd: item.qtd,
      un: item.un,
      marca: item.marca,
      valor: item.valor,
      max: item.max,
      obs: item.obs,
      ok: item.ok,
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function updateItemInDB(
  itemId: string,
  patch: Partial<ShoppingItem>
): Promise<void> {
  const client = requireClient();

  const payload: Record<string, unknown> = {};
  if (patch.nome !== undefined) payload.nome = patch.nome;
  if (patch.cat !== undefined) payload.cat = patch.cat;
  if (patch.qtd !== undefined) payload.qtd = patch.qtd;
  if (patch.un !== undefined) payload.un = patch.un;
  if (patch.marca !== undefined) payload.marca = patch.marca;
  if (patch.valor !== undefined) payload.valor = patch.valor;
  if (patch.max !== undefined) payload.max = patch.max;
  if (patch.obs !== undefined) payload.obs = patch.obs;
  if (patch.ok !== undefined) payload.ok = patch.ok;

  if (Object.keys(payload).length === 0) return;

  const { error } = await client
    .from('shopping_items')
    .update(payload)
    .eq('id', itemId);
  if (error) throw error;
}

export async function deleteItemInDB(itemId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('shopping_items').delete().eq('id', itemId);
  if (error) throw error;
}

export async function uncheckAllItemsInDB(listId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('shopping_items')
    .update({ ok: false })
    .eq('list_id', listId);
  if (error) throw error;
}
