import { useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import type { AuthResult } from '../hooks/useAuth';

interface AuthBarProps {
  user: User | null;
  authLoading: boolean;
  isSupabaseConfigured: boolean;
  isOnline: boolean;
  syncLoading: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  syncError: string | null;
  localPendingCount: number;
  onSignIn: (email: string, password: string) => Promise<AuthResult>;
  onSignUp: (email: string, password: string) => Promise<AuthResult>;
  onSignOut: () => Promise<void>;
  onMigrateLocal: () => Promise<number>;
  onRetrySync: () => Promise<void>;
}

export function AuthBar({
  user,
  authLoading,
  isSupabaseConfigured,
  isOnline,
  syncLoading,
  isSyncing,
  pendingSyncCount,
  syncError,
  localPendingCount,
  onSignIn,
  onSignUp,
  onSignOut,
  onMigrateLocal,
  onRetrySync,
}: AuthBarProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [migrating, setMigrating] = useState(false);

  if (!isSupabaseConfigured) {
    return (
      <div className="auth-bar">
        <div className="auth-head">
          <span className="api-status">
            <span className="api-dot" aria-hidden="true" />
            {isOnline
              ? 'Modo local (configure o Supabase no .env para sincronizar)'
              : 'Offline · salvando neste aparelho'}
          </span>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const result =
        mode === 'signin'
          ? await onSignIn(email, password)
          : await onSignUp(email, password);

      if (result.error) {
        setFeedback(result.error);
      } else if (result.needsEmailConfirmation) {
        setFeedback(
          'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois entre.'
        );
        setMode('signin');
      } else {
        setEmail('');
        setPassword('');
        setFormOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleMigrate = async () => {
    setMigrating(true);
    setFeedback(null);
    try {
      const count = await onMigrateLocal();
      if (count > 0) {
        setFeedback(
          `${count} ${count === 1 ? 'lista local importada' : 'listas locais importadas'} para sua conta.`
        );
      }
    } catch (err) {
      console.error(err);
      setFeedback('Não foi possível importar as listas locais. Tente novamente.');
    } finally {
      setMigrating(false);
    }
  };

  const renderUserStatusLabel = () => {
    if (!isOnline) {
      return pendingSyncCount > 0
        ? `Offline · ${pendingSyncCount} ${
            pendingSyncCount === 1 ? 'alteração pendente' : 'alterações pendentes'
          }`
        : 'Offline · salvo localmente';
    }
    if (isSyncing || syncLoading) {
      return pendingSyncCount > 0
        ? `Sincronizando (${pendingSyncCount})…`
        : 'Sincronizando…';
    }
    if (pendingSyncCount > 0) {
      return `${pendingSyncCount} ${
        pendingSyncCount === 1 ? 'alteração aguardando envio' : 'alterações aguardando envio'
      }`;
    }
    return user?.email || 'Conectado ao Supabase';
  };

  return (
    <div className="auth-bar">
      <div className="auth-head">
        {authLoading ? (
          <span className="api-status">Verificando sessão…</span>
        ) : user ? (
          <>
            <span className="api-status auth-email">
              <span
                className={`api-dot ${isOnline && pendingSyncCount === 0 ? 'ok' : ''}`}
                aria-hidden="true"
              />
              <span>{renderUserStatusLabel()}</span>
            </span>
            <div className="auth-head-actions">
              {isOnline && pendingSyncCount > 0 && !isSyncing && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => void onRetrySync()}
                >
                  Sincronizar
                </button>
              )}
              <button
                type="button"
                className="btn ghost"
                onClick={() => void onSignOut()}
              >
                Sair
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="api-status">
              <span className="api-dot" aria-hidden="true" />
              {isOnline
                ? 'Modo local (entre para sincronizar)'
                : 'Offline · modo local'}
            </span>
            {isOnline && (
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  setFeedback(null);
                  setFormOpen((prev) => !prev);
                }}
              >
                {formOpen ? 'Fechar' : 'Entrar'}
              </button>
            )}
          </>
        )}
      </div>

      {!user && formOpen && (
        <form className="auth-form" onSubmit={handleSubmit}>
          <input
            type="email"
            required
            placeholder="Seu e-mail"
            aria-label="E-mail"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Sua senha (mín. 6 caracteres)"
            aria-label="Senha"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="auth-actions">
            <button type="submit" className="btn" disabled={submitting}>
              {submitting
                ? 'Aguarde…'
                : mode === 'signin'
                  ? 'Entrar'
                  : 'Criar conta'}
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setFeedback(null);
                setMode((prev) => (prev === 'signin' ? 'signup' : 'signin'));
              }}
            >
              {mode === 'signin' ? 'Criar nova conta' : 'Já tenho conta'}
            </button>
          </div>
        </form>
      )}

      {user && localPendingCount > 0 && (
        <div className="auth-migrate">
          <span>
            Você tem {localPendingCount}{' '}
            {localPendingCount === 1 ? 'lista salva' : 'listas salvas'} só neste aparelho.
          </span>
          <button
            type="button"
            className="btn line"
            disabled={migrating}
            onClick={() => void handleMigrate()}
          >
            {migrating ? 'Importando…' : 'Enviar para nuvem'}
          </button>
        </div>
      )}

      {feedback && (
        <div className="msg" role="status">
          {feedback}
        </div>
      )}

      {syncError && (
        <div className="msg auth-err" role="status">
          <span>{syncError}</span>
          <button
            type="button"
            className="btn ghost"
            onClick={() => void onRetrySync()}
          >
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  );
}
