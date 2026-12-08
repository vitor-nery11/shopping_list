import { useEffect, useState } from 'react';
import {
  buildInviteUrl,
  formatShareError,
  getOrCreateListInvite,
  rotateListInvite,
} from '../services/shareRepository';
import type { ListInvite, ShoppingList, UserProfile } from '../types/shopping';

interface ShareListPanelProps {
  list: ShoppingList;
  currentUser: UserProfile;
  onEnsureSynced?: () => Promise<boolean>;
  onRemoveMember: (memberUserId: string) => Promise<void>;
  onLeaveList: () => Promise<void>;
  onClose: () => void;
}

function getInitials(name: string): string {
  const source = (name || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function ShareListPanel({
  list,
  currentUser,
  onEnsureSynced,
  onRemoveMember,
  onLeaveList,
  onClose,
}: ShareListPanelProps) {
  const isOwner = !list.ownerId || list.ownerId === currentUser.id;
  const [invite, setInvite] = useState<ListInvite | null>(null);
  const [loadingInvite, setLoadingInvite] = useState<boolean>(true);
  const [rotating, setRotating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadInvite = async () => {
      try {
        // Garante que a lista recém-criada já foi persistida na nuvem antes de gerar o convite
        if (onEnsureSynced) {
          await onEnsureSynced();
        }
        const result = await getOrCreateListInvite(list.id, currentUser.id);
        if (!active) return;
        setInvite(result);
        setError(null);
      } catch (err: unknown) {
        if (!active) return;
        setError(formatShareError(err, 'Não foi possível carregar o link de convite.'));
      } finally {
        if (active) setLoadingInvite(false);
      }
    };

    void loadInvite();

    return () => {
      active = false;
    };
  }, [list.id, currentUser.id, onEnsureSynced]);

  const inviteUrl = invite ? buildInviteUrl(invite.token) : '';

  const shareMessage = `Participe da minha lista de compras "${list.nome}" em tempo real: ${inviteUrl}`;

  const handleCopy = async () => {
    if (!inviteUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Não foi possível copiar automaticamente. Selecione e copie o link.');
    }
  };

  const handleNativeShare = async () => {
    if (!inviteUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Lista: ${list.nome}`,
          text: `Participe da minha lista de compras "${list.nome}" em tempo real:`,
          url: inviteUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopy();
  };

  const handleWhatsAppShare = () => {
    if (!inviteUrl) return;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  const handleRotate = async () => {
    setRotating(true);
    setError(null);
    setCopied(false);
    try {
      const next = await rotateListInvite(list.id, currentUser.id);
      setInvite(next);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível gerar um novo link.'
      );
    } finally {
      setRotating(false);
    }
  };

  const handleRemove = async (memberUserId: string) => {
    setBusyMemberId(memberUserId);
    setError(null);
    try {
      await onRemoveMember(memberUserId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível remover este participante.'
      );
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleLeave = async () => {
    setBusyMemberId(currentUser.id);
    setError(null);
    try {
      await onLeaveList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível sair da lista.');
      setBusyMemberId(null);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const members =
    list.members && list.members.length > 0
      ? list.members
      : [
          {
            userId: currentUser.id,
            role: 'owner' as const,
            fullName: currentUser.fullName,
            avatarUrl: currentUser.avatarUrl,
          },
        ];

  return (
    <div
      className="share-sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="share-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Compartilhamento da lista"
      >
        <div className="share-sheet-handle" aria-hidden="true" />
        <div className="share-panel-head">
          <div>
            <b className="share-panel-title">Compartilhar lista em tempo real</b>
            <p className="share-panel-sub">
              Quem abrir este link poderá ver e editar os itens desta lista ao vivo.
            </p>
          </div>
          <button type="button" className="btn ghost" onClick={onClose}>
            Fechar
          </button>
        </div>

        <div className="share-link-box">
          {loadingInvite ? (
            <span className="page-hint">Gerando link de convite…</span>
          ) : (
            <>
              <div
                className="share-quick-actions"
                role="group"
                aria-label="Adicionar participantes"
              >
                <button
                  type="button"
                  className="share-quick-btn"
                  disabled={!inviteUrl}
                  onClick={() => void handleCopy()}
                >
                  <span className="share-quick-icon" aria-hidden="true">
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                    </svg>
                  </span>
                  <span>{copied ? 'Copiado!' : 'Copiar link'}</span>
                </button>

                <button
                  type="button"
                  className="share-quick-btn"
                  disabled={!inviteUrl}
                  onClick={handleWhatsAppShare}
                >
                  <span className="share-quick-icon" aria-hidden="true">
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                    </svg>
                  </span>
                  <span>WhatsApp</span>
                </button>

                <button
                  type="button"
                  className="share-quick-btn"
                  disabled={!inviteUrl}
                  onClick={() => void handleNativeShare()}
                >
                  <span className="share-quick-icon" aria-hidden="true">
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <line x1="19" y1="8" x2="19" y2="14" />
                      <line x1="22" y1="11" x2="16" y2="11" />
                    </svg>
                  </span>
                  <span>Adicionar</span>
                </button>

                {isOwner && (
                  <button
                    type="button"
                    className="share-quick-btn"
                    disabled={rotating}
                    onClick={() => void handleRotate()}
                  >
                    <span className="share-quick-icon" aria-hidden="true">
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                        <path d="M3 3v5h5" />
                        <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                        <path d="M16 16h5v5" />
                      </svg>
                    </span>
                    <span>{rotating ? 'Gerando…' : 'Novo link'}</span>
                  </button>
                )}
              </div>

              {inviteUrl && (
                <div className="share-link-row">
                  <input
                    type="text"
                    readOnly
                    aria-label="Link de convite da lista"
                    value={inviteUrl}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </div>
              )}
            </>
          )}
        </div>

        <div className="share-members">
          <span className="share-members-label">Participantes ({members.length})</span>
          <ul className="share-members-list">
            {members.map((member) => {
              const isSelf = member.userId === currentUser.id;
              return (
                <li key={member.userId} className="share-member-row">
                  <div className="share-member-info">
                    <span className="auth-avatar share-member-avatar" aria-hidden="true">
                      {getInitials(member.fullName)}
                    </span>
                    <div className="share-member-meta">
                      <span className="share-member-name">
                        {member.fullName}
                        {isSelf ? ' (você)' : ''}
                      </span>
                    </div>
                  </div>
                  <div className="share-member-right">
                    <span className="notion-pill">
                      {member.role === 'owner' ? 'Dono' : 'Editor'}
                    </span>
                    {isOwner && member.role !== 'owner' && (
                      <button
                        type="button"
                        className="xd"
                        disabled={busyMemberId === member.userId}
                        onClick={() => void handleRemove(member.userId)}
                      >
                        {busyMemberId === member.userId ? 'Removendo…' : 'Remover'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {!isOwner && (
          <div className="share-leave-row">
            <button
              type="button"
              className="btn line"
              disabled={busyMemberId === currentUser.id}
              onClick={() => void handleLeave()}
            >
              {busyMemberId === currentUser.id ? 'Saindo…' : 'Sair desta lista'}
            </button>
          </div>
        )}

        {error && (
          <div className="msg auth-feedback-err" role="alert">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
