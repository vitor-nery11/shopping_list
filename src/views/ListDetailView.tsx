import { useEffect, useMemo, useRef, useState } from 'react';
import { ReceiptSummary } from '../components/ReceiptSummary';
import { ShareListPanel } from '../components/ShareListPanel';
import { ShoppingItemRow } from '../components/ShoppingItemRow';
import { useListPresence } from '../hooks/useListPresence';
import type { ShoppingItem, ShoppingList, UserProfile } from '../types/shopping';
import { formatShortDate } from '../utils/format';

interface ListDetailViewProps {
  list: ShoppingList;
  currentUser: UserProfile;
  isOnline?: boolean;
  focusQuickAdd?: boolean;
  onBackLists: () => void;
  onGoUpload: () => void;
  onAddItem: (name: string) => ShoppingItem | null;
  onToggleItem: (itemId: string) => void;
  onUpdateItem: (itemId: string, patch: Partial<ShoppingItem>) => void;
  onDeleteItem: (itemId: string) => void;
  onUncheckAll: () => void;
  onRemoveMember: (memberUserId: string) => Promise<void>;
  onLeaveList: () => Promise<void>;
  onEnsureSynced?: () => Promise<boolean>;
}

export function ListDetailView({
  list,
  currentUser,
  isOnline = true,
  focusQuickAdd = false,
  onBackLists,
  onGoUpload,
  onAddItem,
  onToggleItem,
  onUpdateItem,
  onDeleteItem,
  onUncheckAll,
  onRemoveMember,
  onLeaveList,
  onEnsureSynced,
}: ListDetailViewProps) {
  const [newItemName, setNewItemName] = useState('');
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const addInputRef = useRef<HTMLInputElement>(null);

  const memberCount = list.members?.length ?? 1;
  const isShared = memberCount > 1;
  const activeParticipants = useListPresence(list.id, currentUser, isShared);

  useEffect(() => {
    if (focusQuickAdd) {
      addInputRef.current?.focus();
    }
  }, [focusQuickAdd]);

  const groupedCategories = useMemo(() => {
    const groups: Record<string, ShoppingItem[]> = {};
    list.itens.forEach((item) => {
      const cat = item.cat || 'Outros';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(item);
    });

    return Object.entries(groups).map(([category, items]) => ({
      category,
      items: items.slice().sort((a, b) => Number(a.ok) - Number(b.ok)),
    }));
  }, [list.itens]);

  const handleAdd = () => {
    const created = onAddItem(newItemName);
    if (!created) return;
    setNewItemName('');
    setOpenItemId(created.id);
  };

  const shortDate = formatShortDate(list.criada);

  return (
    <section className="page-section list-detail-page">
      <header className="list-topbar">
        <button
          className="list-back-btn"
          type="button"
          aria-label="Voltar para Minhas listas"
          title="Voltar para Minhas listas"
          onClick={onBackLists}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        <h1 className="list-topbar-title">{list.nome}</h1>

        <button
          type="button"
          className={`btn ${shareOpen ? '' : 'line'} share-trigger`}
          aria-expanded={shareOpen}
          aria-label={isShared ? `Compartilhada (${memberCount})` : 'Compartilhar'}
          title={
            isShared
              ? `Lista compartilhada (${memberCount} participantes)`
              : 'Compartilhar lista'
          }
          onClick={() => setShareOpen((prev) => !prev)}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="19" y1="8" x2="19" y2="14" />
            <line x1="22" y1="11" x2="16" y2="11" />
          </svg>
          <span className="share-trigger-count" aria-hidden="true">
            {memberCount}
          </span>
        </button>
      </header>

      <div className="page-meta-props list-meta-bar">
        {shortDate && <span className="notion-pill">Criada em {shortDate}</span>}
        {list.src && <span className="notion-pill">Origem: {list.src}</span>}
        {!isOnline && (
          <span className="notion-pill live-pill">
            <span className="api-dot" aria-hidden="true" />
            Offline · salvo localmente
          </span>
        )}
        {activeParticipants.length > 1 && (
          <span className="notion-pill live-pill">
            <span className="api-dot ok" aria-hidden="true" />
            Ao vivo · {activeParticipants.length} pessoas nesta lista
          </span>
        )}
        <span className="page-hint">Toque em um item para editar.</span>
      </div>

      {shareOpen && (
        <ShareListPanel
          list={list}
          currentUser={currentUser}
          onEnsureSynced={onEnsureSynced}
          onRemoveMember={onRemoveMember}
          onLeaveList={onLeaveList}
          onClose={() => setShareOpen(false)}
        />
      )}

      <ReceiptSummary items={list.itens} />

      <div className="add">
        <input
          ref={addInputRef}
          type="text"
          placeholder="Adicionar item"
          aria-label="Novo item"
          autoComplete="off"
          value={newItemName}
          onChange={(e) => setNewItemName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAdd();
          }}
        />
        <button className="btn" type="button" onClick={handleAdd}>
          Adicionar
        </button>
      </div>

      {groupedCategories.length === 0 ? (
        <div className="empty-card">
          <b>Lista vazia</b>
          <span>Nenhum item na lista. Adicione o primeiro acima.</span>
        </div>
      ) : (
        groupedCategories.map(({ category, items }) => (
          <div key={category} className="cat-group">
            <h2 className="cat-head">
              <span>{category}</span>
              <span className="cat-count">{items.length}</span>
            </h2>
            <ul className="l">
              {items.map((item) => (
                <ShoppingItemRow
                  key={item.id}
                  item={item}
                  isOpen={openItemId === item.id}
                  onToggleCheck={() => onToggleItem(item.id)}
                  onToggleOpen={() =>
                    setOpenItemId((prev) => (prev === item.id ? null : item.id))
                  }
                  onUpdate={(patch) => onUpdateItem(item.id, patch)}
                  onDelete={() => {
                    onDeleteItem(item.id);
                    setOpenItemId(null);
                  }}
                />
              ))}
            </ul>
          </div>
        ))
      )}

      <div className="alts">
        <button className="btn ghost" type="button" onClick={onUncheckAll}>
          Desmarcar todos
        </button>
        <button className="btn ghost" type="button" onClick={onGoUpload}>
          Enviar outro PDF
        </button>
      </div>
    </section>
  );
}
