import type {
  InvitePreview,
  ListInvite,
  ListMember,
  ShoppingList,
  UserProfile,
} from '../types/shopping';
import { uid } from '../utils/format';

const SHARED_STORE_KEY = 'lista-compras-shared-store-v1';
const REALTIME_CHANNEL_NAME = 'lista-compras-realtime-v1';
const LEGACY_USER_CACHE_PREFIX = 'lista-compras-cloud-cache-';

interface LocalInviteRecord {
  id: string;
  listId: string;
  token: string;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
}

interface LocalSharedStore {
  lists: Record<string, ShoppingList>;
  invites: Record<string, LocalInviteRecord>;
}

function createRandomToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return uid().replace(/-/g, '');
}

function loadStore(): LocalSharedStore {
  try {
    const raw = localStorage.getItem(SHARED_STORE_KEY);
    if (!raw) return { lists: {}, invites: {} };
    const parsed = JSON.parse(raw) as Partial<LocalSharedStore>;
    return {
      lists: parsed.lists && typeof parsed.lists === 'object' ? parsed.lists : {},
      invites: parsed.invites && typeof parsed.invites === 'object' ? parsed.invites : {},
    };
  } catch {
    return { lists: {}, invites: {} };
  }
}

function broadcastStoreChange(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(REALTIME_CHANNEL_NAME);
    channel.postMessage({ type: 'store_updated', ts: Date.now() });
    channel.close();
  } catch {
    // Ignora caso o ambiente não suporte BroadcastChannel
  }
}

function saveStore(store: LocalSharedStore): void {
  try {
    localStorage.setItem(SHARED_STORE_KEY, JSON.stringify(store));
    broadcastStoreChange();
  } catch {
    // Ignora falhas de cota do localStorage
  }
}

function ensureOwnerMember(list: ShoppingList, owner: UserProfile): ShoppingList {
  const ownerId = list.ownerId || owner.id;
  const existingMembers = Array.isArray(list.members) ? list.members.slice() : [];
  if (!existingMembers.some((m) => m.userId === ownerId)) {
    existingMembers.unshift({
      userId: owner.id,
      role: 'owner',
      fullName: owner.fullName,
      email: owner.email,
      avatarUrl: owner.avatarUrl,
    });
  }
  return {
    ...list,
    ownerId,
    members: existingMembers,
  };
}

function sortListsByCreatedDesc(lists: ShoppingList[]): ShoppingList[] {
  return lists.slice().sort((a, b) => String(b.criada).localeCompare(String(a.criada)));
}

/**
 * Migra listas antigas salvas no cache por usuário para o store compartilhável.
 */
function migrateLegacyUserCacheIfNeeded(
  user: UserProfile,
  store: LocalSharedStore
): boolean {
  try {
    const legacyKey = LEGACY_USER_CACHE_PREFIX + user.id;
    const raw = localStorage.getItem(legacyKey);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as ShoppingList[];
    if (!Array.isArray(parsed) || parsed.length === 0) return false;

    let changed = false;
    parsed.forEach((list) => {
      if (!store.lists[list.id]) {
        store.lists[list.id] = ensureOwnerMember(list, user);
        changed = true;
      }
    });
    localStorage.removeItem(legacyKey);
    return changed;
  } catch {
    return false;
  }
}

export function loadLocalListsForUser(user: UserProfile): ShoppingList[] {
  const store = loadStore();
  if (migrateLegacyUserCacheIfNeeded(user, store)) {
    saveStore(store);
  }

  const accessible = Object.values(store.lists).filter((list) => {
    if (list.ownerId === user.id) return true;
    return Array.isArray(list.members) && list.members.some((m) => m.userId === user.id);
  });

  return sortListsByCreatedDesc(accessible);
}

export function saveLocalListsForUser(
  user: UserProfile,
  nextUserLists: ShoppingList[]
): void {
  const store = loadStore();
  const nextIds = new Set(nextUserLists.map((l) => l.id));

  // Remove listas que este usuário tinha acesso e excluiu/saiu
  Object.keys(store.lists).forEach((listId) => {
    const existing = store.lists[listId];
    const hasAccess =
      existing.ownerId === user.id ||
      (Array.isArray(existing.members) &&
        existing.members.some((m) => m.userId === user.id));

    if (hasAccess && !nextIds.has(listId)) {
      if (existing.ownerId === user.id) {
        delete store.lists[listId];
        Object.keys(store.invites).forEach((token) => {
          if (store.invites[token].listId === listId) {
            delete store.invites[token];
          }
        });
      } else if (Array.isArray(existing.members)) {
        store.lists[listId] = {
          ...existing,
          members: existing.members.filter((m) => m.userId !== user.id),
        };
      }
    }
  });

  // Atualiza/insere as listas do usuário preservando membros existentes
  nextUserLists.forEach((list) => {
    const existing = store.lists[list.id];
    if (existing) {
      store.lists[list.id] = {
        ...list,
        ownerId: existing.ownerId || list.ownerId || user.id,
        members:
          list.members && list.members.length > 0 ? list.members : existing.members,
      };
    } else {
      store.lists[list.id] = ensureOwnerMember(list, user);
    }
  });

  saveStore(store);
}

export function getOrCreateLocalInvite(listId: string, userId: string): ListInvite {
  const store = loadStore();
  const list = store.lists[listId];
  const canAccess =
    list &&
    (list.ownerId === userId ||
      (Array.isArray(list.members) && list.members.some((m) => m.userId === userId)));
  if (!canAccess) {
    throw new Error('Sem permissão para compartilhar esta lista.');
  }

  const existing = Object.values(store.invites).find(
    (inv) => inv.listId === listId && !inv.revokedAt
  );
  if (existing) {
    return {
      id: existing.id,
      listId: existing.listId,
      token: existing.token,
      createdAt: existing.createdAt,
    };
  }

  const created: LocalInviteRecord = {
    id: uid(),
    listId,
    token: createRandomToken(),
    createdBy: userId,
    createdAt: new Date().toISOString(),
    revokedAt: null,
  };
  store.invites[created.token] = created;
  saveStore(store);

  return {
    id: created.id,
    listId: created.listId,
    token: created.token,
    createdAt: created.createdAt,
  };
}

export function rotateLocalInvite(listId: string, userId: string): ListInvite {
  const store = loadStore();
  const list = store.lists[listId];
  if (!list || list.ownerId !== userId) {
    throw new Error('Apenas o dono da lista pode gerar um novo link.');
  }

  const now = new Date().toISOString();
  Object.values(store.invites).forEach((inv) => {
    if (inv.listId === listId && !inv.revokedAt) {
      inv.revokedAt = now;
    }
  });

  const created: LocalInviteRecord = {
    id: uid(),
    listId,
    token: createRandomToken(),
    createdBy: userId,
    createdAt: now,
    revokedAt: null,
  };
  store.invites[created.token] = created;
  saveStore(store);

  return {
    id: created.id,
    listId: created.listId,
    token: created.token,
    createdAt: created.createdAt,
  };
}

export function getLocalInvitePreview(token: string): InvitePreview | null {
  const store = loadStore();
  const inv = store.invites[token.trim()];
  if (!inv || inv.revokedAt) return null;

  const list = store.lists[inv.listId];
  if (!list) return null;

  const owner = list.members?.find((m) => m.role === 'owner');
  return {
    listId: list.id,
    listName: list.nome,
    ownerName: owner?.fullName || 'Usuário',
  };
}

export function acceptLocalInvite(token: string, user: UserProfile): string {
  const store = loadStore();
  const inv = store.invites[token.trim()];
  if (!inv || inv.revokedAt) {
    throw new Error('Convite inválido ou expirado.');
  }

  const list = store.lists[inv.listId];
  if (!list) {
    throw new Error('Esta lista não existe mais.');
  }

  const members: ListMember[] = Array.isArray(list.members) ? list.members.slice() : [];
  if (!members.some((m) => m.userId === user.id)) {
    members.push({
      userId: user.id,
      role: 'editor',
      fullName: user.fullName,
      email: user.email,
      avatarUrl: user.avatarUrl,
    });
    store.lists[list.id] = {
      ...list,
      members,
    };
    saveStore(store);
  }

  return list.id;
}

export function removeLocalMember(
  listId: string,
  targetUserId: string,
  actingUserId: string
): void {
  const store = loadStore();
  const list = store.lists[listId];
  if (!list) return;

  const isOwner = list.ownerId === actingUserId;
  const isSelf = targetUserId === actingUserId;
  if (!isOwner && !isSelf) {
    throw new Error('Sem permissão para remover este participante.');
  }
  if (targetUserId === list.ownerId) {
    throw new Error('O dono não pode ser removido da própria lista.');
  }

  store.lists[listId] = {
    ...list,
    members: (list.members || []).filter((m) => m.userId !== targetUserId),
  };
  saveStore(store);
}

export function subscribeLocalRealtime(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === SHARED_STORE_KEY) {
      onChange();
    }
  };
  window.addEventListener('storage', handleStorage);

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(REALTIME_CHANNEL_NAME);
      channel.onmessage = () => {
        onChange();
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    window.removeEventListener('storage', handleStorage);
    channel?.close();
  };
}
