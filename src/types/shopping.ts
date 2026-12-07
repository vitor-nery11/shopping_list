export type ViewName =
  'home' | 'listas' | 'upload' | 'review' | 'list' | 'auth' | 'invite';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
}

export type ListMemberRole = 'owner' | 'editor';

export interface ListMember {
  userId: string;
  role: ListMemberRole;
  fullName: string;
  email: string;
  avatarUrl: string | null;
}

export interface ListInvite {
  id: string;
  listId: string;
  token: string;
  createdAt: string;
}

export interface InvitePreview {
  listId: string;
  listName: string;
  ownerName: string;
}

export interface ShoppingItem {
  id: string;
  nome: string;
  cat: string | null;
  qtd: number;
  un: string | null;
  marca: string | null;
  valor: number | null;
  max: number | null;
  obs: string | null;
  ok: boolean;
}

export interface ShoppingList {
  id: string;
  nome: string;
  src: string;
  criada: string;
  itens: ShoppingItem[];
  ownerId?: string;
  members?: ListMember[];
}

export interface ShoppingDatabase {
  listas: ShoppingList[];
}

export interface DraftItem {
  id: string;
  nome: string;
  marca: string | null;
  qtd: number;
  un: string | null;
  valor: number | null;
  max: number | null;
  obs: string | null;
  cat: string | null;
  bloco: string | null;
  on: boolean;
}

export interface RawAIItem {
  nome?: unknown;
  marca?: unknown;
  quantidade?: unknown;
  unidade?: unknown;
  valor?: unknown;
  valor_max?: unknown;
  observacao?: unknown;
  categoria?: unknown;
}

export interface RawAIBlock {
  titulo?: unknown;
  itens?: RawAIItem[];
}

export interface RawAIResponse {
  blocos?: RawAIBlock[];
  itens?: RawAIItem[];
}

export interface GeminiError extends Error {
  code: string;
}
