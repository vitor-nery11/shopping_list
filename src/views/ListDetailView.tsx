import { useEffect, useMemo, useRef, useState } from 'react';
import { ReceiptSummary } from '../components/ReceiptSummary';
import { ShoppingItemRow } from '../components/ShoppingItemRow';
import type { ShoppingItem, ShoppingList } from '../types/shopping';
import { formatShortDate } from '../utils/format';

interface ListDetailViewProps {
  list: ShoppingList;
  focusQuickAdd?: boolean;
  onBackLists: () => void;
  onGoUpload: () => void;
  onAddItem: (name: string) => ShoppingItem | null;
  onToggleItem: (itemId: string) => void;
  onUpdateItem: (itemId: string, patch: Partial<ShoppingItem>) => void;
  onDeleteItem: (itemId: string) => void;
  onUncheckAll: () => void;
}

export function ListDetailView({
  list,
  focusQuickAdd = false,
  onBackLists,
  onGoUpload,
  onAddItem,
  onToggleItem,
  onUpdateItem,
  onDeleteItem,
  onUncheckAll,
}: ListDetailViewProps) {
  const [newItemName, setNewItemName] = useState('');
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const addInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOpenItemId(null);
    if (focusQuickAdd) {
      addInputRef.current?.focus();
    }
  }, [list.id, focusQuickAdd]);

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
  const subtitle = `${shortDate ? `Criada em ${shortDate}. ` : ''}${
    list.src ? `Extraída de ${list.src}. ` : ''
  }Toque em um item para editar.`;

  return (
    <section>
      <button className="btn ghost back" type="button" onClick={onBackLists}>
        ← Minhas listas
      </button>
      <h1>{list.nome}</h1>
      <p className="src">{subtitle}</p>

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
        <p className="src">Nenhum item na lista. Adicione o primeiro acima.</p>
      ) : (
        groupedCategories.map(({ category, items }) => (
          <div key={category}>
            <h2>{category}</h2>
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
