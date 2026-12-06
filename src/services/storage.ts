import { API_KEY_STORAGE_KEY, STORAGE_KEY } from '../constants/shopping';
import type { ShoppingDatabase, ShoppingItem } from '../types/shopping';
import { uid } from '../utils/format';

interface LegacyDatabase {
  listas?: ShoppingDatabase['listas'];
  nome?: string;
  src?: string;
  itens?: ShoppingItem[];
}

export function loadDatabase(): ShoppingDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { listas: [] };

    const parsed = JSON.parse(raw) as LegacyDatabase;
    if (Array.isArray(parsed.listas)) {
      return { listas: parsed.listas };
    }

    // Migração compatível com o formato legado do protótipo HTML
    if (Array.isArray(parsed.itens) && parsed.itens.length > 0) {
      return {
        listas: [
          {
            id: uid(),
            nome: parsed.nome || 'Compras',
            src: parsed.src || '',
            criada: new Date().toISOString(),
            itens: parsed.itens,
          },
        ],
      };
    }

    return { listas: [] };
  } catch {
    return { listas: [] };
  }
}

export function saveDatabase(db: ShoppingDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Silencioso caso o navegador bloqueie ou exceda cota do localStorage
  }
}

export function getSavedApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function saveApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignora falhas de storage
  }
}

export function resolveGeminiApiKey(): string {
  const envKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (envKey) return envKey;
  return getSavedApiKey();
}

export function isApiKeyFromEnv(): boolean {
  return Boolean(import.meta.env.VITE_GEMINI_API_KEY?.trim());
}
