import { useEffect, useState } from 'react';
import {
  buildInviteUrl,
  getOrCreateListInvite,
  rotateListInvite,
} from '../services/shareRepository';
import type { ListInvite, ShoppingList, UserProfile } from '../types/shopping';

interface ShareListPanelProps {
  list: ShoppingList;
  currentUser: UserProfile;
  onRemoveMember: (memberUserId: string) => Promise<void>;
  onLeaveList: () => Promise<void>;
  onClose: () => void;
}

function getInitials(name: string, email: string): string {
  const source = (name || email || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function ShareListPanel({
  list,
  currentUser,
  onRemoveMember,
  onLeaveList,
  onClose,
}: ShareListPanelProps) {
  const isOwner = !list.ownerId || list.ownerId === currentUser.id;
  const [invite, setInvite] = useState<ListInvite | null>(null);
  const [loadingInvite, setLoadingInvite] = useState<boolean>(isOwner);
  const [rotating, setRotating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner) return;

    let active = true;

    void getOrCreateListInvite(list.id, currentUser.id)
      .then((result) => {
        if (!active) return;
        setInvite(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar o link de convite.'
        );
      })
      .finally(() => {
        if (active) setLoadingInvite(false);
      });

    return () => {
      active = false;
    };
  }, [isOwner, list.id, currentUser.id]);

  const inviteUrl = invite ? buildInviteUrl(invite.token) : '';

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

  const members =
    list.members && list.members.length > 0
      ? list.members
      : [
          {
            userId: currentUser.id,
            role: 'owner' as const,
            fullName: currentUser.fullName,
            email: currentUser.email,
            avatarUrl: currentUser.avatarUrl,
          },
        ];

  return (
    <div className="share-panel" role="region" aria-label="Compartilhamento da lista">
      <div className="share-panel-head">
        <div>
          <b className="share-panel-title">Compartilhar lista em tempo real</b>
          <p className="share-panel-sub">
            {isOwner
              ? 'Quem abrir este link poderá ver e editar os itens desta lista ao vivo.'
              : 'Você participa desta lista compartilhada como editor.'}
          </p>
        </div>
        <button type="button" className="btn ghost" onClick={onClose}>
          Fechar
        </button>
      </div>

      {isOwner && (
        <div className="share-link-box">
          {loadingInvite ? (
            <span className="page-hint">Gerando link de convite…</span>
          ) : (
            <>
              <div className="share-link-row">
                <input
                  type="text"
                  readOnly
                  aria-label="Link de convite da lista"
                  value={inviteUrl}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={!inviteUrl}
                  onClick={() => void handleCopy()}
                >
                  {copied ? 'Link copiado!' : 'Copiar link'}
                </button>
              </div>
              <div className="share-link-actions">
                <button
                  type="button"
                  className="btn ghost"
                  disabled={rotating}
                  onClick={() => void handleRotate()}
                >
                  {rotating ? 'Gerando novo link…' : 'Gerar novo link (revogar anterior)'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="share-members">
        <span className="share-members-label">
          Participantes ({members.length})
        </span>
        <ul className="share-members-list">
          {members.map((member) => {
            const isSelf = member.userId === currentUser.id;
            return (
              <li key={member.userId} className="share-member-row">
                <div className="share-member-info">
                  <span className="auth-avatar share-member-avatar" aria-hidden="true">
                    {getInitials(member.fullName, member.email)}
                  </span>
                  <div className="share-member-meta">
                    <span className="share-member-name">
                      {member.fullName}
                      {isSelf ? ' (você)' : ''}
                    </span>
                    {member.email && (
                      <span className="share-member-email">{member.email}</span>
                    )}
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
  );
}
