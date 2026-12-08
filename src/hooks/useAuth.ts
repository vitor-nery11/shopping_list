import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  getLocalSessionUser,
  localHasValidResetToken,
  localRequestPasswordReset,
  localResetPasswordWithToken,
  localSignIn,
  localSignOut,
  localSignUp,
} from '../services/localAuth';
import { fetchUserProfile, upsertUserProfile } from '../services/profileRepository';
import type { UserProfile } from '../types/shopping';

export interface AuthResult {
  error: string | null;
  needsEmailConfirmation?: boolean;
  localResetPath?: string;
}

function hasRecoveryParamsInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  return hash.includes('type=recovery') || search.includes('type=recovery');
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar (verifique sua caixa de entrada).';
  }
  if (lower.includes('user already registered')) {
    return 'Este e-mail já está cadastrado. Tente entrar com sua senha.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (lower.includes('new password should be different')) {
    return 'A nova senha precisa ser diferente da senha atual.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Muitas solicitações em sequência. Aguarde alguns instantes e tente novamente.';
  }
  if (lower.includes('auth session missing') || lower.includes('expired')) {
    return 'Link de recuperação inválido ou expirado. Solicite um novo link.';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'Informe um endereço de e-mail válido.';
  }
  return message;
}

function supabaseUserToProfile(user: User): UserProfile {
  const email = user.email || '';
  const metadata = (user.user_metadata || {}) as {
    full_name?: unknown;
    avatar_url?: unknown;
  };
  const metaName =
    typeof metadata.full_name === 'string' ? metadata.full_name.trim() : '';
  const metaAvatar =
    typeof metadata.avatar_url === 'string' && metadata.avatar_url.trim()
      ? metadata.avatar_url.trim()
      : null;

  return {
    id: user.id,
    fullName: metaName || (email ? email.split('@')[0] : 'Usuário'),
    email,
    avatarUrl: metaAvatar,
  };
}

export function useAuth() {
  const [user, setUser] = useState<UserProfile | null>(() =>
    isSupabaseConfigured ? null : getLocalSessionUser()
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState<boolean>(() =>
    isSupabaseConfigured ? hasRecoveryParamsInUrl() : false
  );

  useEffect(() => {
    if (!supabase) return;

    let active = true;

    const hydrateSessionUser = (authUser: User | null) => {
      if (!active) return;

      if (!authUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      const fallbackProfile = supabaseUserToProfile(authUser);
      setUser(fallbackProfile);
      setLoading(false);

      void fetchUserProfile(authUser.id).then((dbProfile) => {
        if (!active) return;
        if (dbProfile) {
          setUser(dbProfile);
        } else {
          // Garante o registro de perfil caso a conta exista sem linha em public.profiles
          void upsertUserProfile(fallbackProfile).then((created) => {
            if (active && created) setUser(created);
          });
        }
      });
    };

    supabase.auth
      .getSession()
      .then(({ data }) => {
        hydrateSessionUser(data.session?.user ?? null);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      } else if (event === 'SIGNED_OUT') {
        setPasswordRecoveryMode(false);
      }
      hydrateSessionUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        const result = await localSignIn(email, password);
        if (result.user) {
          setUser(result.user);
        }
        return { error: result.error };
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      return { error: error ? translateAuthError(error.message) : null };
    },
    []
  );

  const signUp = useCallback(
    async (fullName: string, email: string, password: string): Promise<AuthResult> => {
      const trimmedName = fullName.trim();
      if (!trimmedName) {
        return { error: 'Informe seu nome para criar a conta.' };
      }

      if (!supabase) {
        const result = await localSignUp(trimmedName, email, password);
        if (result.user) {
          setUser(result.user);
        }
        return { error: result.error };
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: trimmedName,
          },
        },
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      const needsConfirmation = Boolean(data.user && !data.session);
      return { error: null, needsEmailConfirmation: needsConfirmation };
    },
    []
  );

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      return { error: 'Informe um endereço de e-mail válido.' };
    }

    if (!supabase) {
      return localRequestPasswordReset(trimmedEmail);
    }

    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/redefinir-senha`
        : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
      redirectTo,
    });
    return { error: error ? translateAuthError(error.message) : null };
  }, []);

  const updatePassword = useCallback(
    async (newPassword: string, localResetToken?: string): Promise<AuthResult> => {
      if (newPassword.length < 6) {
        return { error: 'A senha precisa ter pelo menos 6 caracteres.' };
      }

      if (!supabase) {
        return localResetPasswordWithToken(localResetToken || '', newPassword);
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: translateAuthError(error.message) };
      }

      setPasswordRecoveryMode(false);
      return { error: null };
    },
    []
  );

  const clearPasswordRecovery = useCallback(() => {
    setPasswordRecoveryMode(false);
  }, []);

  const hasValidLocalResetToken = useCallback((token: string): boolean => {
    if (isSupabaseConfigured) return false;
    return localHasValidResetToken(token);
  }, []);

  const signOut = useCallback(async () => {
    setPasswordRecoveryMode(false);
    if (!supabase) {
      localSignOut();
      setUser(null);
      return;
    }
    await supabase.auth.signOut();
  }, []);

  return {
    user,
    loading,
    isSupabaseConfigured,
    passwordRecoveryMode,
    signIn,
    signUp,
    signOut,
    requestPasswordReset,
    updatePassword,
    clearPasswordRecovery,
    hasValidLocalResetToken,
  };
}
