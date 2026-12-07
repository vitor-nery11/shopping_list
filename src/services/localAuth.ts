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
