import {
  deleteItemInDB,
  deleteListInDB,
  insertItemInDB,
  insertListsWithItems,
  uncheckAllItemsInDB,
  updateItemInDB,
  updateListNameInDB,
} from './shoppingRepository';
import type { ShoppingItem, ShoppingList } from '../types/shopping';
import { uid } from '../utils/format';

const QUEUE_STORAGE_PREFIX = 'lista-compras-sync-queue-';

export type QueueMutationPayload =
  | { type: 'create_lists'; lists: ShoppingList[] }
  | { type: 'rename_list'; listId: string; nome: string }
  | { type: 'delete_list'; listId: string }
  | { type: 'add_item'; listId: string; item: ShoppingItem }
  | { type: 'update_item'; listId: string; itemId: string; patch: Partial<ShoppingItem> }
  | { type: 'delete_item'; listId: string; itemId: string }
  | { type: 'uncheck_all'; listId: string };

export type QueuedMutation = QueueMutationPayload & {
  id: string;
  createdAt: number;
  attempts: number;
};

export interface QueueFlushResult {
  processed: number;
  remaining: number;
  error: unknown | null;
  isTransientError: boolean;
}

export function loadQueue(userId: string): QueuedMutation[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_PREFIX + userId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QueuedMutation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQueue(userId: string, queue: QueuedMutation[]): void {
  try {
    if (queue.length === 0) {
      localStorage.removeItem(QUEUE_STORAGE_PREFIX + userId);
    } else {
      localStorage.setItem(QUEUE_STORAGE_PREFIX + userId, JSON.stringify(queue));
    }
  } catch {
    // Ignora falhas de cota do localStorage
  }
}

const inFlightMutationIds = new Set<string>();

/**
 * Compacta (coalesce) a fila antes de adicionar uma nova mutação,
 * evitando operações redundantes quando o usuário edita offline.
 * Entradas cujo ID esteja em `lockedIds` (em voo na rede) nunca são modificadas
 * para evitar perda de edições concorrentes.
 */
export function compactEnqueue(
  currentQueue: QueuedMutation[],
  payload: QueueMutationPayload,
  lockedIds: ReadonlySet<string> = inFlightMutationIds
): QueuedMutation[] {
  const queue = currentQueue.slice();
  const makeEntry = (data: QueueMutationPayload): QueuedMutation => ({
    ...data,
    id: uid(),
    createdAt: Date.now(),
    attempts: 0,
  });

  switch (payload.type) {
    case 'rename_list': {
      // Se a lista ainda está em um create_lists pendente (e não em voo), atualiza o nome lá dentro
      for (let i = queue.length - 1; i >= 0; i--) {
        const entry = queue[i];
        if (lockedIds.has(entry.id)) continue;

        if (entry.type === 'create_lists') {
          const idx = entry.lists.findIndex((l) => l.id === payload.listId);
          if (idx >= 0) {
            const updatedLists = entry.lists.slice();
            updatedLists[idx] = { ...updatedLists[idx], nome: payload.nome };
            queue[i] = { ...entry, lists: updatedLists };
            return queue;
          }
        }
        if (entry.type === 'rename_list' && entry.listId === payload.listId) {
          queue[i] = { ...entry, nome: payload.nome };
          return queue;
        }
      }
      queue.push(makeEntry(payload));
      return queue;
    }

    case 'delete_list': {
      // Remove qualquer operação pendente (não em voo) ligada a essa lista
      let existedOnlyInUnlockedQueue = false;
      let hasLockedDependency = false;
      const filtered: QueuedMutation[] = [];

      for (const entry of queue) {
        if (lockedIds.has(entry.id)) {
          if (
            (entry.type === 'create_lists' &&
              entry.lists.some((l) => l.id === payload.listId)) ||
            ('listId' in entry && entry.listId === payload.listId)
          ) {
            hasLockedDependency = true;
          }
          filtered.push(entry);
          continue;
        }

        if (entry.type === 'create_lists') {
          const hasList = entry.lists.some((l) => l.id === payload.listId);
          if (hasList) {
            existedOnlyInUnlockedQueue = true;
            const remainingLists = entry.lists.filter((l) => l.id !== payload.listId);
            if (remainingLists.length > 0) {
              filtered.push({ ...entry, lists: remainingLists });
            }
            continue;
          }
        }
        if ('listId' in entry && entry.listId === payload.listId) {
          continue;
        }
        filtered.push(entry);
      }

      // Se a lista nunca chegou ao banco (e não está em voo), não precisa enviar DELETE
      if (!existedOnlyInUnlockedQueue || hasLockedDependency) {
        filtered.push(makeEntry(payload));
      }
      return filtered;
    }

    case 'update_item': {
      // Mescla com add_item, create_lists ou update_item pendente (não em voo) para o mesmo item
      for (let i = queue.length - 1; i >= 0; i--) {
        const entry = queue[i];
        if (lockedIds.has(entry.id)) continue;

        if (entry.type === 'update_item' && entry.itemId === payload.itemId) {
          queue[i] = { ...entry, patch: { ...entry.patch, ...payload.patch } };
          return queue;
        }
        if (entry.type === 'add_item' && entry.item.id === payload.itemId) {
          queue[i] = { ...entry, item: { ...entry.item, ...payload.patch } };
          return queue;
        }
        if (entry.type === 'create_lists') {
          const listIdx = entry.lists.findIndex((l) => l.id === payload.listId);
          if (listIdx >= 0) {
            const targetList = entry.lists[listIdx];
            const itemIdx = targetList.itens.findIndex((it) => it.id === payload.itemId);
            if (itemIdx >= 0) {
              const updatedItems = targetList.itens.slice();
              updatedItems[itemIdx] = { ...updatedItems[itemIdx], ...payload.patch };
              const updatedLists = entry.lists.slice();
              updatedLists[listIdx] = { ...targetList, itens: updatedItems };
              queue[i] = { ...entry, lists: updatedLists };
              return queue;
            }
          }
        }
      }
      queue.push(makeEntry(payload));
      return queue;
    }

    case 'delete_item': {
      let existedOnlyInUnlockedQueue = false;
      let hasLockedDependency = false;
      const filtered: QueuedMutation[] = [];

      for (const entry of queue) {
        if (lockedIds.has(entry.id)) {
          if (
            (entry.type === 'add_item' && entry.item.id === payload.itemId) ||
            (entry.type === 'update_item' && entry.itemId === payload.itemId) ||
            (entry.type === 'create_lists' &&
              entry.lists.some((l) => l.itens.some((it) => it.id === payload.itemId)))
          ) {
            hasLockedDependency = true;
          }
          filtered.push(entry);
          continue;
        }

        if (entry.type === 'update_item' && entry.itemId === payload.itemId) {
          continue;
        }
        if (entry.type === 'add_item' && entry.item.id === payload.itemId) {
          existedOnlyInUnlockedQueue = true;
          continue;
        }
        if (entry.type === 'create_lists') {
          const listIdx = entry.lists.findIndex((l) => l.id === payload.listId);
          if (listIdx >= 0) {
            const targetList = entry.lists[listIdx];
            if (targetList.itens.some((it) => it.id === payload.itemId)) {
              existedOnlyInUnlockedQueue = true;
              const updatedLists = entry.lists.slice();
              updatedLists[listIdx] = {
                ...targetList,
                itens: targetList.itens.filter((it) => it.id !== payload.itemId),
              };
              filtered.push({ ...entry, lists: updatedLists });
              continue;
            }
          }
        }
        filtered.push(entry);
      }

      if (!existedOnlyInUnlockedQueue || hasLockedDependency) {
        filtered.push(makeEntry(payload));
      }
      return filtered;
    }

    case 'uncheck_all': {
      let alreadyHasUncheck = false;
      const updated = queue.map((entry) => {
        if (lockedIds.has(entry.id)) return entry;

        if (entry.type === 'uncheck_all' && entry.listId === payload.listId) {
          alreadyHasUncheck = true;
          return entry;
        }
        if (entry.type === 'add_item' && entry.listId === payload.listId) {
          return { ...entry, item: { ...entry.item, ok: false } };
        }
        if (
          entry.type === 'update_item' &&
          entry.listId === payload.listId &&
          entry.patch.ok !== undefined
        ) {
          return { ...entry, patch: { ...entry.patch, ok: false } };
        }
        if (entry.type === 'create_lists') {
          const listIdx = entry.lists.findIndex((l) => l.id === payload.listId);
          if (listIdx >= 0) {
            const updatedLists = entry.lists.slice();
            updatedLists[listIdx] = {
              ...updatedLists[listIdx],
              itens: updatedLists[listIdx].itens.map((it) => ({ ...it, ok: false })),
            };
            return { ...entry, lists: updatedLists };
          }
        }
        return entry;
      });

      if (!alreadyHasUncheck) {
        updated.push(makeEntry(payload));
      }
      return updated;
    }

    case 'create_lists':
    case 'add_item':
    default: {
      queue.push(makeEntry(payload));
      return queue;
    }
  }
}

export function enqueueMutation(
  userId: string,
  payload: QueueMutationPayload
): QueuedMutation[] {
  const next = compactEnqueue(loadQueue(userId), payload);
  saveQueue(userId, next);
  return next;
}

export function isTransientNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }

  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message || '')
        : String(err || '');

  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  if (!Number.isNaN(status) && (status === 408 || status === 429 || status >= 500)) {
    return true;
  }

  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('timeout') ||
    lower.includes('aborterror') ||
    lower.includes('err_internet_disconnected')
  );
}

async function executeMutation(userId: string, entry: QueuedMutation): Promise<void> {
  switch (entry.type) {
    case 'create_lists':
      await insertListsWithItems(userId, entry.lists);
      return;
    case 'rename_list':
      await updateListNameInDB(entry.listId, entry.nome);
      return;
    case 'delete_list':
      await deleteListInDB(entry.listId);
      return;
    case 'add_item':
      await insertItemInDB(userId, entry.listId, entry.item);
      return;
    case 'update_item':
      await updateItemInDB(entry.itemId, entry.patch);
      return;
    case 'delete_item':
      await deleteItemInDB(entry.itemId);
      return;
    case 'uncheck_all':
      await uncheckAllItemsInDB(entry.listId);
      return;
  }
}

// Lock por userId para evitar execuções concorrentes da fila
const activeFlushes = new Map<string, Promise<QueueFlushResult>>();

export function flushMutationQueue(
  userId: string,
  onProgress?: (remaining: number) => void
): Promise<QueueFlushResult> {
  const existing = activeFlushes.get(userId);
  if (existing) return existing;

  const runner = (async (): Promise<QueueFlushResult> => {
    let processed = 0;

    while (true) {
      const queue = loadQueue(userId);
      if (queue.length === 0) {
        onProgress?.(0);
        return { processed, remaining: 0, error: null, isTransientError: false };
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        onProgress?.(queue.length);
        return {
          processed,
          remaining: queue.length,
          error: null,
          isTransientError: true,
        };
      }

      const head = queue[0];
      inFlightMutationIds.add(head.id);
      try {
        await executeMutation(userId, head);
        // Relê a fila após o await para preservar novas mutações adicionadas enquanto esta rodava
        const latest = loadQueue(userId);
        const remainingQueue = latest.filter((m) => m.id !== head.id);
        saveQueue(userId, remainingQueue);
        processed += 1;
        onProgress?.(remainingQueue.length);
      } catch (err) {
        // Incrementa contador de tentativas no item que falhou
        const latest = loadQueue(userId);
        const updated = latest.map((m) =>
          m.id === head.id ? { ...m, attempts: m.attempts + 1 } : m
        );
        saveQueue(userId, updated);
        onProgress?.(updated.length);

        return {
          processed,
          remaining: updated.length,
          error: err,
          isTransientError: isTransientNetworkError(err),
        };
      } finally {
        inFlightMutationIds.delete(head.id);
      }
    }
  })().finally(() => {
    activeFlushes.delete(userId);
  });

  activeFlushes.set(userId, runner);
  return runner;
}
