import type { UserProfile } from '../types/shopping';
import { uid } from '../utils/format';

const LOCAL_USERS_KEY = 'lista-compras-local-users-v1';
const LOCAL_SESSION_KEY = 'lista-compras-local-session-v1';

interface StoredLocalUser {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  passwordHash: string;
  createdAt: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function loadLocalUsers(): StoredLocalUser[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredLocalUser[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalUsers(users: StoredLocalUser[]): void {
  try {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
  } catch {
    // Ignora falhas de cota do localStorage
  }
}

function toProfile(user: StoredLocalUser): UserProfile {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    avatarUrl: user.avatarUrl,
  };
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    try {
      const bytes = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Continua para fallback determinístico abaixo
    }
  }

  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16)}`;
}

export function getLocalSessionUser(): UserProfile | null {
  try {
    const userId = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!userId) return null;
    const found = loadLocalUsers().find((u) => u.id === userId);
    return found ? toProfile(found) : null;
  } catch {
    return null;
  }
}

function setLocalSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(LOCAL_SESSION_KEY, userId);
    } else {
      localStorage.removeItem(LOCAL_SESSION_KEY);
    }
  } catch {
    // Ignora falhas de storage
  }
}

export async function localSignUp(
  fullName: string,
  rawEmail: string,
  password: string
): Promise<{ user: UserProfile | null; error: string | null }> {
  const trimmedName = fullName.trim();
  const email = normalizeEmail(rawEmail);

  if (!trimmedName) {
    return { user: null, error: 'Informe seu nome para criar a conta.' };
  }
  if (!email || !email.includes('@')) {
    return { user: null, error: 'Informe um endereço de e-mail válido.' };
  }
  if (password.length < 6) {
    return { user: null, error: 'A senha precisa ter pelo menos 6 caracteres.' };
  }

  const users = loadLocalUsers();
  if (users.some((u) => u.email === email)) {
    return {
      user: null,
      error: 'Este e-mail já está cadastrado. Tente entrar com sua senha.',
    };
  }

  const id = uid();
  const passwordHash = await hashPassword(password, id);
  const created: StoredLocalUser = {
    id,
    fullName: trimmedName,
    email,
    avatarUrl: null,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  saveLocalUsers([...users, created]);
  setLocalSessionUserId(created.id);

  return { user: toProfile(created), error: null };
}

export async function localSignIn(
  rawEmail: string,
  password: string
): Promise<{ user: UserProfile | null; error: string | null }> {
  const email = normalizeEmail(rawEmail);
  const users = loadLocalUsers();
  const found = users.find((u) => u.email === email);

  if (!found) {
    return { user: null, error: 'E-mail ou senha incorretos.' };
  }

  const expectedHash = await hashPassword(password, found.id);
  if (found.passwordHash !== expectedHash) {
    return { user: null, error: 'E-mail ou senha incorretos.' };
  }

  setLocalSessionUserId(found.id);
  return { user: toProfile(found), error: null };
}

export function localSignOut(): void {
  setLocalSessionUserId(null);
}

const LOCAL_RESET_TOKENS_KEY = 'lista-compras-local-reset-tokens-v1';
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

interface LocalResetTokenRecord {
  token: string;
  userId: string;
  expiresAt: number;
}

function loadResetTokens(): LocalResetTokenRecord[] {
  try {
    const raw = sessionStorage.getItem(LOCAL_RESET_TOKENS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalResetTokenRecord[];
    const now = Date.now();
    return Array.isArray(parsed)
      ? parsed.filter((entry) => entry && entry.expiresAt > now)
      : [];
  } catch {
    return [];
  }
}

function saveResetTokens(tokens: LocalResetTokenRecord[]): void {
  try {
    if (tokens.length === 0) {
      sessionStorage.removeItem(LOCAL_RESET_TOKENS_KEY);
    } else {
      sessionStorage.setItem(LOCAL_RESET_TOKENS_KEY, JSON.stringify(tokens));
    }
  } catch {
    // Ignora falhas de sessionStorage
  }
}

export function localRequestPasswordReset(rawEmail: string): {
  error: string | null;
  localResetPath?: string;
} {
  const email = normalizeEmail(rawEmail);
  if (!email || !email.includes('@')) {
    return { error: 'Informe um endereço de e-mail válido.' };
  }

  const found = loadLocalUsers().find((u) => u.email === email);
  if (!found) {
    // Resposta neutra para não expor se o e-mail existe ou não
    return { error: null };
  }

  const token = uid();
  const nextTokens = [
    ...loadResetTokens().filter((t) => t.userId !== found.id),
    { token, userId: found.id, expiresAt: Date.now() + RESET_TOKEN_TTL_MS },
  ];
  saveResetTokens(nextTokens);

  return {
    error: null,
    localResetPath: `/redefinir-senha?token=${encodeURIComponent(token)}`,
  };
}

export function localHasValidResetToken(token: string): boolean {
  const clean = token.trim();
  if (!clean) return false;
  return loadResetTokens().some((entry) => entry.token === clean);
}

export async function localResetPasswordWithToken(
  token: string,
  newPassword: string
): Promise<{ error: string | null }> {
  const clean = token.trim();
  if (newPassword.length < 6) {
    return { error: 'A senha precisa ter pelo menos 6 caracteres.' };
  }

  const tokens = loadResetTokens();
  const record = tokens.find((entry) => entry.token === clean);
  if (!record) {
    return { error: 'Link de redefinição inválido ou expirado. Solicite um novo link.' };
  }

  const users = loadLocalUsers();
  const idx = users.findIndex((u) => u.id === record.userId);
  if (idx < 0) {
    saveResetTokens(tokens.filter((entry) => entry.token !== clean));
    return { error: 'Link de redefinição inválido ou expirado. Solicite um novo link.' };
  }

  const targetUser = users[idx];
  const nextHash = await hashPassword(newPassword, targetUser.id);
  const updatedUsers = users.slice();
  updatedUsers[idx] = { ...targetUser, passwordHash: nextHash };
  saveLocalUsers(updatedUsers);
  saveResetTokens(tokens.filter((entry) => entry.token !== clean));

  return { error: null };
}
