import { useState } from 'react';
import type { UserProfile } from '../types/shopping';

interface AuthBarProps {
  user: UserProfile;
  isSupabaseConfigured: boolean;
  isOnline: boolean;
  syncLoading: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  syncError: string | null;
  localPendingCount: number;
  onSignOut: () => Promise<void>;
  onMigrateLocal: () => Promise<number>;
  onRetrySync: () => Promise<void>;
}

function getInitials(name: string, email: string): string {
  const source = (name || email || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AuthBar({
  user,
  isSupabaseConfigured,
  isOnline,
  syncLoading,
  isSyncing,
  pendingSyncCount,
  syncError,
  localPendingCount,
  onSignOut,
  onMigrateLocal,
  onRetrySync,
}: AuthBarProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [migrating, setMigrating] = useState(false);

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

  const renderStatusText = () => {
    if (!isOnline) {
      return pendingSyncCount > 0
        ? `Offline · ${pendingSyncCount} ${
            pendingSyncCount === 1 ? 'alteração pendente' : 'alterações pendentes'
          }`
        : 'Offline · salvo localmente';
    }
    if (isSupabaseConfigured && (isSyncing || syncLoading)) {
      return pendingSyncCount > 0
        ? `Sincronizando (${pendingSyncCount})…`
        : 'Sincronizando…';
    }
    if (isSupabaseConfigured && pendingSyncCount > 0) {
      return `${pendingSyncCount} ${
        pendingSyncCount === 1 ? 'alteração aguardando envio' : 'alterações aguardando envio'
      }`;
    }
    return null;
  };

  const statusText = renderStatusText();
  const displayName = user.fullName || user.email;

  return (
    <div className="auth-bar">
      <div className="auth-head">
        <div className="auth-user-pill">
          <span className="auth-avatar" aria-hidden="true">
            {getInitials(user.fullName, user.email)}
          </span>
          <div className="auth-user-meta">
            <span className="auth-user-name">{displayName}</span>
            {statusText ? (
              <span className="api-status auth-substatus">
                <span
                  className={`api-dot ${isOnline && pendingSyncCount === 0 ? 'ok' : ''}`}
                  aria-hidden="true"
                />
                <span>{statusText}</span>
              </span>
            ) : (
              <span className="auth-user-email">{user.email}</span>
            )}
          </div>
        </div>

        <div className="auth-head-actions">
          {isSupabaseConfigured && isOnline && pendingSyncCount > 0 && !isSyncing && (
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
      </div>

      {localPendingCount > 0 && (
        <div className="auth-migrate">
          <span>
            Você tem {localPendingCount}{' '}
            {localPendingCount === 1 ? 'lista antiga salva' : 'listas antigas salvas'} neste
            aparelho.
          </span>
          <button
            type="button"
            className="btn line"
            disabled={migrating}
            onClick={() => void handleMigrate()}
          >
            {migrating ? 'Importando…' : 'Importar para minha conta'}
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
