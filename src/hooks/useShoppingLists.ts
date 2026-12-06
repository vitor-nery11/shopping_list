import { useCallback, useEffect, useRef, useState } from 'react';
import {
  enqueueMutation,
  flushMutationQueue,
  loadQueue,
  type QueueMutationPayload,
} from '../services/offlineQueue';
import { fetchUserLists } from '../services/shoppingRepository';
import { loadDatabase, saveDatabase } from '../services/storage';
import type { DraftItem, ShoppingItem, ShoppingList } from '../types/shopping';
import { fileNameToListTitle, formatShortDate, isUuid, uid } from '../utils/format';
import { useOnlineStatus } from './useOnlineStatus';

const USER_CACHE_PREFIX = 'lista-compras-cloud-cache-';
const ITEM_EDIT_DEBOUNCE_MS = 400;
const MAX_RETRY_BACKOFF_MS = 30_000;

interface PendingDebounceEntry {
  listId: string;
  patch: Partial<ShoppingItem>;
}

function loadUserCache(userId: string): ShoppingList[] {
  try {
    const raw = localStorage.getItem(USER_CACHE_PREFIX + userId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ShoppingList[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUserCache(userId: string, lists: ShoppingList[]): void {
  try {
    localStorage.setItem(USER_CACHE_PREFIX + userId, JSON.stringify(lists));
  } catch {
    // Ignora falhas de cota do storage
  }
}

export function useShoppingLists(
  userId: string | null,
  cloudSyncEnabled = true
) {
  const isOnline = useOnlineStatus();
  const useCloud = Boolean(userId && cloudSyncEnabled);

  const [prevScope, setPrevScope] = useState<string>(() => `${userId ?? ''}:${cloudSyncEnabled}`);
  const [lists, setLists] = useState<ShoppingList[]>(() =>
    userId ? loadUserCache(userId) : []
  );
  const [loading, setLoading] = useState<boolean>(useCloud);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() =>
    useCloud && userId ? loadQueue(userId).length : 0
  );
  const [cloudLocalPendingCount, setCloudLocalPendingCount] = useState<number>(() =>
    loadDatabase().listas.length
  );

  // Ajusta estado sincronamente quando o usuário autenticado muda (padrão oficial React 19)
  const currentScope = `${userId ?? ''}:${cloudSyncEnabled}`;
  if (prevScope !== currentScope) {
    setPrevScope(currentScope);
    setSyncError(null);
    if (!userId) {
      setLists([]);
      setPendingSyncCount(0);
      setLoading(false);
    } else {
      setLists(loadUserCache(userId));
      setPendingSyncCount(cloudSyncEnabled ? loadQueue(userId).length : 0);
      setCloudLocalPendingCount(loadDatabase().listas.length);
      setLoading(cloudSyncEnabled);
    }
  }

  const localPendingCount = userId ? cloudLocalPendingCount : 0;

  // Debounce por item para agrupar digitação rápida antes de enfileirar
  const itemPatchTimers = useRef<Map<string, number>>(new Map());
  const itemPendingPatches = useRef<Map<string, PendingDebounceEntry>>(new Map());

  // Controle de retry com backoff exponencial
  const retryTimerRef = useRef<number | null>(null);
  const retryAttemptRef = useRef<number>(0);
  const syncRunnerRef = useRef<() => Promise<boolean>>(async () => true);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  /**
   * Converte imediatamente quaisquer edições ainda em debounce em mutações
   * persistidas na fila offline (evita perda de dados ao fechar aba/trocar tela).
   */
  const flushPendingDebounces = useCallback((targetUserId: string | null) => {
    if (!targetUserId || itemPendingPatches.current.size === 0) return;

    itemPatchTimers.current.forEach((timerId) => window.clearTimeout(timerId));
    itemPatchTimers.current.clear();

    let latestCount = loadQueue(targetUserId).length;
    itemPendingPatches.current.forEach(({ listId, patch }, itemId) => {
      const next = enqueueMutation(targetUserId, {
        type: 'update_item',
        listId,
        itemId,
        patch,
      });
      latestCount = next.length;
    });
    itemPendingPatches.current.clear();
    setPendingSyncCount(latestCount);
  }, []);

  const syncPendingQueue = useCallback(async (): Promise<boolean> => {
    if (!userId || !cloudSyncEnabled) return true;

    flushPendingDebounces(userId);
    const currentQueue = loadQueue(userId);
    setPendingSyncCount(currentQueue.length);

    if (currentQueue.length === 0) {
      clearRetryTimer();
      retryAttemptRef.current = 0;
      return true;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      clearRetryTimer();
      setSyncError(null);
      return false;
    }

    setIsSyncing(true);
    try {
      const result = await flushMutationQueue(userId, (remaining) => {
        setPendingSyncCount(remaining);
      });

      if (result.remaining === 0) {
        clearRetryTimer();
        retryAttemptRef.current = 0;
        setSyncError(null);
        return true;
      }

      if (result.isTransientError) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setSyncError(null);
        } else {
          setSyncError(
            `Conexão instável. ${result.remaining} ${
              result.remaining === 1 ? 'alteração aguarda' : 'alterações aguardam'
            } sincronização.`
          );
          // Agenda nova tentativa automática com backoff exponencial (2s -> 4s -> 8s -> 16s -> 30s)
          const delay = Math.min(
            2000 * 2 ** retryAttemptRef.current,
            MAX_RETRY_BACKOFF_MS
          );
          retryAttemptRef.current += 1;
          clearRetryTimer();
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            void syncRunnerRef.current();
          }, delay);
        }
        return false;
      }

      console.error('Erro permanente ao sincronizar fila com o Supabase:', result.error);
      setSyncError(
        'Não foi possível salvar na nuvem. Verifique sua sessão ou as permissões no Supabase.'
      );
      return false;
    } finally {
      setIsSyncing(false);
    }
  }, [userId, cloudSyncEnabled, flushPendingDebounces, clearRetryTimer]);

  useEffect(() => {
    syncRunnerRef.current = syncPendingQueue;
  }, [syncPendingQueue]);

  const reloadFromCloud = useCallback(async () => {
    if (!userId || !cloudSyncEnabled) return;

    setLoading(true);
    setSyncError(null);

    // Regra offline-first: nunca sobrescreve dados locais enquanto houver mutações na fila
    const queueDrained = await syncPendingQueue();
    if (!queueDrained) {
      setLoading(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false);
      return;
    }

    try {
      const remoteLists = await fetchUserLists(userId);
      // Garante que nenhuma mutação entrou na fila enquanto o fetch estava em andamento
      if (loadQueue(userId).length === 0) {
        setLists(remoteLists);
        saveUserCache(userId, remoteLists);
      }
    } catch (err) {
      console.error('Erro ao carregar listas do Supabase:', err);
      setSyncError(
        'Não foi possível atualizar do Supabase. Exibindo dados salvos neste aparelho.'
      );
    } finally {
      setLoading(false);
    }
  }, [userId, cloudSyncEnabled, syncPendingQueue]);

  // Garante flush dos debounces antes de sair da página ou ao trocar de usuário
  useEffect(() => {
    if (!userId || !cloudSyncEnabled) return;

    const handleBeforeUnload = () => {
      flushPendingDebounces(userId);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingDebounces(userId);
      } else if (document.visibilityState === 'visible' && navigator.onLine) {
        if (loadQueue(userId).length > 0) {
          void syncRunnerRef.current();
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushPendingDebounces(userId);
      clearRetryTimer();
    };
  }, [userId, cloudSyncEnabled, flushPendingDebounces, clearRetryTimer]);

  // Sincroniza automaticamente assim que a conexão volta
  useEffect(() => {
    if (!userId || !cloudSyncEnabled || !isOnline) return;
    if (loadQueue(userId).length > 0) {
      retryAttemptRef.current = 0;
      const timerId = window.setTimeout(() => {
        void syncRunnerRef.current();
      }, 0);
      return () => window.clearTimeout(timerId);
    }
  }, [userId, cloudSyncEnabled, isOnline]);

  // Carrega listas da nuvem ao autenticar um usuário
  useEffect(() => {
    clearRetryTimer();
    retryAttemptRef.current = 0;
    if (!userId || !cloudSyncEnabled) return;

    let cancelled = false;
    const timerId = window.setTimeout(() => {
      if (!cancelled) {
        void reloadFromCloud();
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [userId, cloudSyncEnabled, reloadFromCloud, clearRetryTimer]);

  // Persiste no cache isolado do usuário logado
  useEffect(() => {
    if (!userId) return;
    saveUserCache(userId, lists);
  }, [lists, userId]);

  const queueCloudMutation = useCallback(
    (payload: QueueMutationPayload) => {
      if (!userId || !cloudSyncEnabled) return;
      const next = enqueueMutation(userId, payload);
      setPendingSyncCount(next.length);
      void syncPendingQueue();
    },
    [userId, cloudSyncEnabled, syncPendingQueue]
  );

  const migrateLocalToCloud = useCallback(async (): Promise<number> => {
    if (!userId) return 0;
    const localLists = loadDatabase().listas;
    if (localLists.length === 0) return 0;

    // Normaliza UUIDs para garantir compatibilidade com PostgreSQL antes de enfileirar
    const normalized: ShoppingList[] = localLists.map((list) => ({
      ...list,
      id: isUuid(list.id) ? list.id : uid(),
      itens: list.itens.map((item) => ({
        ...item,
        id: isUuid(item.id) ? item.id : uid(),
      })),
    }));

    saveDatabase({ listas: [] });
    setCloudLocalPendingCount(0);
    setLists((prev) => [...normalized, ...prev]);

    if (cloudSyncEnabled) {
      const next = enqueueMutation(userId, { type: 'create_lists', lists: normalized });
      setPendingSyncCount(next.length);
      await syncPendingQueue();
    }

    return normalized.length;
  }, [userId, cloudSyncEnabled, syncPendingQueue]);

  const createEmptyList = useCallback(
    (rawName: string): ShoppingList => {
      const criada = new Date().toISOString();
      const nome = rawName.trim() || `Lista de ${formatShortDate(criada)}`;
      const newList: ShoppingList = {
        id: uid(),
        nome,
        src: '',
        criada,
        itens: [],
      };
      setLists((prev) => [newList, ...prev]);
      queueCloudMutation({ type: 'create_lists', lists: [newList] });
      return newList;
    },
    [queueCloudMutation]
  );

  const createListsFromDraft = useCallback(
    (draftItems: DraftItem[], src: string): ShoppingList[] => {
      const included = draftItems.filter((item) => item.on && item.nome.trim());
      if (included.length === 0) return [];

      const stem = fileNameToListTitle(src);
      const criada = new Date().toISOString();
      const grouped = new Map<string, ShoppingItem[]>();

      included.forEach((draft) => {
        const key = draft.bloco || '';
        const listItems = grouped.get(key) || [];
        listItems.push({
          id: uid(),
          nome: draft.nome.trim(),
          cat: draft.cat,
          qtd: draft.qtd,
          un: draft.un,
          marca: draft.marca,
          valor: draft.valor,
          max: draft.max,
          obs: draft.obs,
          ok: false,
        });
        grouped.set(key, listItems);
      });

      const created: ShoppingList[] = Array.from(grouped.entries()).map(
        ([blockTitle, itens]) => ({
          id: uid(),
          nome: blockTitle || stem || `Lista de ${formatShortDate(criada)}`,
          src,
          criada,
          itens,
        })
      );

      setLists((prev) => [...created, ...prev]);
      queueCloudMutation({ type: 'create_lists', lists: created });
      return created;
    },
    [queueCloudMutation]
  );

  const renameList = useCallback(
    (listId: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;

      setLists((prev) =>
        prev.map((list) => (list.id === listId ? { ...list, nome: trimmed } : list))
      );
      queueCloudMutation({ type: 'rename_list', listId, nome: trimmed });
    },
    [queueCloudMutation]
  );

  const deleteList = useCallback(
    (listId: string) => {
      // Descarta debounces pendentes de itens dessa lista
      itemPendingPatches.current.forEach((entry, itemId) => {
        if (entry.listId === listId) {
          const timerId = itemPatchTimers.current.get(itemId);
          if (timerId) window.clearTimeout(timerId);
          itemPatchTimers.current.delete(itemId);
          itemPendingPatches.current.delete(itemId);
        }
      });

      setLists((prev) => prev.filter((list) => list.id !== listId));
      queueCloudMutation({ type: 'delete_list', listId });
    },
    [queueCloudMutation]
  );

  const addItemToList = useCallback(
    (listId: string, nome: string): ShoppingItem | null => {
      const trimmed = nome.trim();
      if (!trimmed) return null;

      const newItem: ShoppingItem = {
        id: uid(),
        nome: trimmed,
        cat: null,
        qtd: 1,
        un: null,
        marca: null,
        valor: null,
        max: null,
        obs: null,
        ok: false,
      };

      setLists((prev) =>
        prev.map((list) =>
          list.id === listId ? { ...list, itens: [...list.itens, newItem] } : list
        )
      );

      queueCloudMutation({ type: 'add_item', listId, item: newItem });
      return newItem;
    },
    [queueCloudMutation]
  );

  const updateItem = useCallback(
    (listId: string, itemId: string, patch: Partial<ShoppingItem>) => {
      setLists((prev) =>
        prev.map((list) => {
          if (list.id !== listId) return list;
          return {
            ...list,
            itens: list.itens.map((item) =>
              item.id === itemId ? { ...item, ...patch } : item
            ),
          };
        })
      );

      if (userId && cloudSyncEnabled) {
        const previous = itemPendingPatches.current.get(itemId);
        itemPendingPatches.current.set(itemId, {
          listId,
          patch: { ...(previous?.patch || {}), ...patch },
        });

        const existingTimer = itemPatchTimers.current.get(itemId);
        if (existingTimer) window.clearTimeout(existingTimer);

        const timerId = window.setTimeout(() => {
          const entry = itemPendingPatches.current.get(itemId);
          itemPendingPatches.current.delete(itemId);
          itemPatchTimers.current.delete(itemId);
          if (entry) {
            queueCloudMutation({
              type: 'update_item',
              listId: entry.listId,
              itemId,
              patch: entry.patch,
            });
          }
        }, ITEM_EDIT_DEBOUNCE_MS);

        itemPatchTimers.current.set(itemId, timerId);
      }
    },
    [userId, cloudSyncEnabled, queueCloudMutation]
  );

  const toggleItemChecked = useCallback(
    (listId: string, itemId: string) => {
      let nextChecked: boolean | null = null;

      setLists((prev) =>
        prev.map((list) => {
          if (list.id !== listId) return list;
          return {
            ...list,
            itens: list.itens.map((item) => {
              if (item.id !== itemId) return item;
              nextChecked = !item.ok;
              return { ...item, ok: nextChecked };
            }),
          };
        })
      );

      if (userId && cloudSyncEnabled && nextChecked !== null) {
        queueCloudMutation({
          type: 'update_item',
          listId,
          itemId,
          patch: { ok: nextChecked },
        });
      }
    },
    [userId, cloudSyncEnabled, queueCloudMutation]
  );

  const deleteItem = useCallback(
    (listId: string, itemId: string) => {
      const existingTimer = itemPatchTimers.current.get(itemId);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        itemPatchTimers.current.delete(itemId);
        itemPendingPatches.current.delete(itemId);
      }

      setLists((prev) =>
        prev.map((list) => {
          if (list.id !== listId) return list;
          return {
            ...list,
            itens: list.itens.filter((item) => item.id !== itemId),
          };
        })
      );

      queueCloudMutation({ type: 'delete_item', listId, itemId });
    },
    [queueCloudMutation]
  );

  const uncheckAllItems = useCallback(
    (listId: string) => {
      itemPendingPatches.current.forEach((entry, itemId) => {
        if (entry.listId === listId && entry.patch.ok !== undefined) {
          itemPendingPatches.current.set(itemId, {
            ...entry,
            patch: { ...entry.patch, ok: false },
          });
        }
      });

      setLists((prev) =>
        prev.map((list) => {
          if (list.id !== listId) return list;
          return {
            ...list,
            itens: list.itens.map((item) => ({ ...item, ok: false })),
          };
        })
      );

      queueCloudMutation({ type: 'uncheck_all', listId });
    },
    [queueCloudMutation]
  );

  return {
    lists,
    loading,
    isOnline,
    isSyncing,
    pendingSyncCount,
    syncError,
    localPendingCount,
    reloadFromCloud,
    syncPendingQueue,
    migrateLocalToCloud,
    createEmptyList,
    createListsFromDraft,
    renameList,
    deleteList,
    addItemToList,
    updateItem,
    toggleItemChecked,
    deleteItem,
    uncheckAllItems,
  };
}
