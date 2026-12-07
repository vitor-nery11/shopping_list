import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { acceptListInvite, getInvitePreview } from '../services/shareRepository';
import type { InvitePreview, UserProfile } from '../types/shopping';

interface InviteViewProps {
  currentUser: UserProfile;
  onAccepted: (listId: string) => Promise<void>;
  onGoLists: () => void;
}

export function InviteView({ currentUser, onAccepted, onGoLists }: InviteViewProps) {
  const { token = '' } = useParams<{ token: string }>();
  const [loadedToken, setLoadedToken] = useState<string | null>(null);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loading = loadedToken !== token;

  useEffect(() => {
    let active = true;

    void getInvitePreview(token)
      .then((result) => {
        if (!active) return;
        setPreview(result);
        setError(
          result ? null : 'Este link de convite é inválido, expirou ou foi revogado.'
        );
      })
      .catch(() => {
        if (!active) return;
        setPreview(null);
        setError('Não foi possível validar este link de convite.');
      })
      .finally(() => {
        if (active) setLoadedToken(token);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleAccept = async () => {
    setAccepting(true);
    setError(null);
    try {
      const listId = await acceptListInvite(token, currentUser);
      await onAccepted(listId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar na lista.');
      setAccepting(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-card invite-card">
        <header className="auth-page-header">
          <span className="home-eyebrow">Convite de lista compartilhada</span>
          <h1>
            {loading
              ? 'Verificando convite…'
              : preview
                ? preview.listName
                : 'Convite indisponível'}
          </h1>
          {preview && (
            <p className="home-subtitle">
              <b>{preview.ownerName}</b> convidou você para colaborar nesta lista em tempo
              real.
            </p>
          )}
        </header>

        {loading && (
          <div className="skeleton-stack" aria-busy="true">
            <div className="skeleton skeleton-row" />
          </div>
        )}

        {error && (
          <div className="msg auth-feedback-err" role="alert">
            {error}
          </div>
        )}

        {!loading && preview && (
          <div className="invite-actions">
            <button
              type="button"
              className="btn auth-submit"
              disabled={accepting}
              onClick={() => void handleAccept()}
            >
              {accepting ? 'Entrando na lista…' : 'Entrar na lista compartilhada'}
            </button>
            <button
              type="button"
              className="btn ghost"
              disabled={accepting}
              onClick={onGoLists}
            >
              Cancelar
            </button>
          </div>
        )}

        {!loading && !preview && (
          <button type="button" className="btn" onClick={onGoLists}>
            Ir para minhas listas
          </button>
        )}
      </div>
    </section>
  );
}
