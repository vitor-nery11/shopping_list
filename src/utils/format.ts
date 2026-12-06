import type { ShoppingItem, ShoppingList } from '../types/shopping';

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Converte strings numéricas brasileiras (ex: "1.234,50", "R$ 5,49") ou números para number | null.
 */
export function parseNumber(value: unknown): number | null {
  let raw = String(value == null ? '' : value)
    .trim()
    .replace(/[R$\s]/g, '');

  if (!raw) return null;
  if (raw.includes(',')) {
    raw = raw.replace(/\./g, '').replace(',', '.');
  }

  const parsed = parseFloat(raw);
  return Number.isNaN(parsed) || parsed < 0 ? null : parsed;
}

export function formatDecimalInput(value: number | null): string {
  return value != null ? String(value).replace('.', ',') : '';
}

export function normalizeString(value: unknown): string | null {
  const cleaned = value == null ? '' : String(value).trim();
  return cleaned && cleaned.toLowerCase() !== 'null' ? cleaned : null;
}

export function itemSubtotal(item: Pick<ShoppingItem, 'qtd' | 'valor'>): number {
  return item.valor != null ? item.qtd * item.valor : 0;
}

export function listTotal(list: Pick<ShoppingList, 'itens'>): number {
  return list.itens.reduce((sum, item) => sum + itemSubtotal(item), 0);
}

export function monthKey(criada: string): string {
  const date = new Date(criada);
  if (Number.isNaN(date.getTime())) return '0000-00';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatShortDate(criada: string): string {
  const date = new Date(criada);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
}

export function formatMonthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  if (!year) return 'Sem data';
  const label = new Date(year, month - 1, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function fileNameToListTitle(fileName: string): string {
  if (!/\.(pdf|txt|md|jpe?g|png|webp|heic|heif)$/i.test(fileName)) return '';
  return fileName
    .replace(/\.(pdf|txt|md|jpe?g|png|webp|heic|heif)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
}
