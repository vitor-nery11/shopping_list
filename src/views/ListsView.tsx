import { useEffect, useMemo, useRef, useState } from 'react';
import type { ShoppingList } from '../types/shopping';
import {
  formatBRL,
  formatMonthLabel,
  formatShortDate,
  listTotal,
  monthKey,
} from '../utils/format';

interface ListsViewProps {
  lists: ShoppingList[];
  currentUserId: string;
  loading?: boolean;
  onBackHome: () => void;
  onGoUpload: () => void;
  onOpenList: (listId: string) => void;
  onCreateList: (name: string) => void;
  onRenameList: (listId: string, newName: string) => void;
  onDeleteList: (listId: string) => void;
  onLeaveList: (listId: string) => Promise<void>;
}

export function ListsView({
  lists,
  currentUserId,
  loading = false,
  onBackHome,
  onGoUpload,
  onOpenList,
  onCreateList,
  onRenameList,
  onDeleteList,
  onLeaveList,
}: ListsViewProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [deleteArmedId, setDeleteArmedId] = useState<string | null>(null);

  const newInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (creating) {
      newInputRef.current?.focus();
    }
  }, [creating]);

  useEffect(() => {
    if (editingId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingId]);

  const groupedByMonth = useMemo(() => {
    const groups: Record<string, ShoppingList[]> = {};
    lists.forEach((list) => {
      const key = monthKey(list.criada);
      if (!groups[key]) groups[key] = [];
      groups[key].push(list);
    });

    return Object.keys(groups)
      .sort()
      .reverse()
      .map((key) => ({
        key,
        label: formatMonthLabel(key),
        items: groups[key]
          .slice()
          .sort((a, b) => String(b.criada).localeCompare(String(a.criada))),
      }));
  }, [lists]);

  const handleConfirmCreate = () => {
    onCreateList(newName);
    setNewName('');
    setCreating(false);
  };

  const handleStartRename = (list: ShoppingList) => {
    setDeleteArmedId(null);
    setEditingId(list.id);
    setEditingName(list.nome);
  };

  const handleSaveRename = (listId: string) => {
    if (editingName.trim()) {
      onRenameList(listId, editingName);
    }
    setEditingId(null);
  };

  const handleDeleteClick = (listId: string) => {
    setEditingId(null);
    if (deleteArmedId === listId) {
      onDeleteList(listId);
      setDeleteArmedId(null);
    } else {
      setDeleteArmedId(listId);
    }
  };

  return (
    <section className="page-section">
      <button className="btn ghost back" type="button" onClick={onBackHome}>
        ← Início
      </button>

      <header className="page-header">
        <span className="home-eyebrow">Histórico mensal</span>
        <h1>Minhas listas</h1>
        <p className="src">Organizadas pelo mês em que foram criadas.</p>
      </header>

      <div className="new-box">
        {!creating ? (
          <div className="lists-toolbar">
            <button
              className="btn"
              type="button"
              onClick={() => {
                setNewName('');
                setCreating(true);
              }}
            >
              + Criar lista
            </button>
            <button className="btn line" type="button" onClick={onGoUpload}>
              Enviar arquivo
            </button>
          </div>
        ) : (
          <div className="ed">
            <input
              ref={newInputRef}
              maxLength={60}
              placeholder="Nome da lista"
              aria-label="Nome da nova lista"
              autoComplete="off"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirmCreate();
                else if (e.key === 'Escape') setCreating(false);
              }}
            />
            <button className="btn" type="button" onClick={handleConfirmCreate}>
              Criar
            </button>
            <button
              className="btn ghost"
              type="button"
              onClick={() => setCreating(false)}
            >
              Cancelar
            </button>
          </div>
        )}
      </div>

      <hr className="page-divider" />

      {loading && lists.length === 0 ? (
        <div className="skeleton-stack" aria-busy="true" aria-label="Carregando listas">
          <div className="skeleton skeleton-heading" />
          <div className="skeleton skeleton-row" />
          <div className="skeleton skeleton-row" />
        </div>
      ) : groupedByMonth.length === 0 ? (
        <div className="empty-card">
          <b>Nenhuma lista por aqui</b>
          <span>
            Você ainda não tem listas. Crie uma lista acima ou envie um PDF, uma foto ou
            um arquivo .txt.
          </span>
        </div>
      ) : (
        groupedByMonth.map((group) => {
          const monthSum = group.items.reduce((sum, list) => sum + listTotal(list), 0);
          return (
            <div key={group.key} className="month-group">
              <h2 className="mh">
                <span>{group.label}</span>
                <span className="mt">{formatBRL(monthSum)}</span>
              </h2>
              <ul className="l">
                {group.items.map((list) => {
                  const checkedCount = list.itens.filter((item) => item.ok).length;

                  if (editingId === list.id) {
                    return (
                      <li key={list.id} className="lc">
                        <div className="ed">
                          <input
                            ref={renameInputRef}
                            maxLength={60}
                            aria-label="Nome da lista"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRename(list.id);
                              else if (e.key === 'Escape') setEditingId(null);
                            }}
                          />
                          <button
                            className="btn"
                            type="button"
                            onClick={() => handleSaveRename(list.id)}
                          >
                            Salvar
                          </button>
                          <button
                            className="btn ghost"
                            type="button"
                            onClick={() => setEditingId(null)}
                          >
                            Cancelar
                          </button>
                        </div>
                      </li>
                    );
                  }

                  const memberCount = list.members?.length ?? 1;
                  const isShared = memberCount > 1;
                  const isOwner = !list.ownerId || list.ownerId === currentUserId;

                  return (
                    <li key={list.id} className="lc">
                      <button
                        className="lm"
                        type="button"
                        onClick={() => onOpenList(list.id)}
                      >
                        <span className="nm">
                          {list.nome}
                          {isShared && (
                            <span className="notion-pill list-shared-pill">
                              Compartilhada · {memberCount}
                            </span>
                          )}
                        </span>
                        <span className="meta">
                          {formatShortDate(list.criada)}, {checkedCount} de{' '}
                          {list.itens.length} itens
                        </span>
                      </button>

                      <div className="sub">
                        <div className="price">{formatBRL(listTotal(list))}</div>
                      </div>

                      <div className="acts">
                        {isOwner ? (
                          <>
                            <button
                              className="xr"
                              type="button"
                              onClick={() => handleStartRename(list)}
                            >
                              Renomear
                            </button>
                            <button
                              className="xd"
                              type="button"
                              onClick={() => handleDeleteClick(list.id)}
                            >
                              {deleteArmedId === list.id
                                ? 'Toque de novo para apagar'
                                : 'Apagar'}
                            </button>
                          </>
                        ) : (
                          <button
                            className="xd"
                            type="button"
                            onClick={() => void onLeaveList(list.id)}
                          >
                            Sair da lista
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })
      )}
    </section>
  );
}
