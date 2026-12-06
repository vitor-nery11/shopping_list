import { Fragment, useState } from 'react';
import { ReviewItemCard } from '../components/ReviewItemCard';
import { CATEGORIES, createBlankDraftItem } from '../constants/shopping';
import { useJumpScroll } from '../hooks/useJumpScroll';
import type { DraftItem } from '../types/shopping';

interface ReviewViewProps {
  draftItems: DraftItem[];
  sourceName: string;
  onChangeDraft: (items: DraftItem[]) => void;
  onBackUpload: () => void;
  onConfirm: () => void;
}

export function ReviewView({
  draftItems,
  sourceName,
  onChangeDraft,
  onBackUpload,
  onConfirm,
}: ReviewViewProps) {
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [focusItemId, setFocusItemId] = useState<string | null>(null);
  const { visible: showJump, atBottom, jump } = useJumpScroll(draftItems.length);

  const hasBlocks = draftItems.some((item) => Boolean(item.bloco));
  const includedItems = draftItems.filter((item) => item.on && item.nome.trim());
  const selectedBlocksCount = new Set(includedItems.map((item) => item.bloco || '')).size;

  const confirmLabel =
    selectedBlocksCount > 1
      ? `Criar ${selectedBlocksCount} listas (${includedItems.length} itens)`
      : `Confirmar lista (${includedItems.length} ${
          includedItems.length === 1 ? 'item' : 'itens'
        })`;

  const handleUpdateItem = (id: string, patch: Partial<DraftItem>) => {
    setValidationMessage(null);
    onChangeDraft(
      draftItems.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveItem = (id: string) => {
    onChangeDraft(draftItems.filter((item) => item.id !== id));
  };

  const handleToggleBlock = (blockName: string, checked: boolean) => {
    onChangeDraft(
      draftItems.map((item) =>
        (item.bloco || '') === blockName ? { ...item, on: checked } : item
      )
    );
  };

  const handleAddRow = () => {
    const lastBlock =
      draftItems.length > 0 ? draftItems[draftItems.length - 1].bloco : null;
    const blank = createBlankDraftItem(lastBlock);
    onChangeDraft([...draftItems, blank]);
    setFocusItemId(blank.id);
  };

  const handleConfirmClick = () => {
    if (includedItems.length === 0) {
      setValidationMessage('Inclua ao menos um item com nome para criar a lista.');
      return;
    }
    setValidationMessage(null);
    onConfirm();
  };

  return (
    <section>
      <h1>Revisar itens</h1>

      {showJump && (
        <button className="btn jump" type="button" onClick={jump}>
          {atBottom ? '↑ Ir para o início' : '↓ Ir para o fim'}
        </button>
      )}

      <p className="src">
        {draftItems.length}{' '}
        {draftItems.length === 1 ? 'linha encontrada' : 'linhas encontradas'} em{' '}
        {sourceName}. Os campos em amarelo não estavam no arquivo. Corrija o que precisar.
      </p>

      <div>
        {draftItems.map((item, index) => {
          const currentBlock = item.bloco || '';
          const prevBlock = index > 0 ? draftItems[index - 1].bloco || '' : null;
          const showBlockHeader = hasBlocks && (index === 0 || currentBlock !== prevBlock);

          const blockGroup = showBlockHeader
            ? draftItems.filter((x) => (x.bloco || '') === currentBlock)
            : [];
          const blockChecked = blockGroup.some((x) => x.on);

          return (
            <Fragment key={item.id}>
              {showBlockHeader && (
                <label className="bh">
                  <input
                    type="checkbox"
                    checked={blockChecked}
                    onChange={(e) => handleToggleBlock(currentBlock, e.target.checked)}
                  />
                  <span>
                    Salvar <b>{currentBlock || 'Sem título'}</b> como lista
                  </span>
                  <span className="mt">
                    {blockGroup.length}{' '}
                    {blockGroup.length === 1 ? 'item' : 'itens'}
                  </span>
                </label>
              )}

              <ReviewItemCard
                item={item}
                autoFocusName={focusItemId === item.id}
                onChange={(patch) => handleUpdateItem(item.id, patch)}
                onRemove={() => handleRemoveItem(item.id)}
              />
            </Fragment>
          );
        })}
      </div>

      <datalist id="cats">
        {CATEGORIES.map((category) => (
          <option key={category} value={category} />
        ))}
      </datalist>

      <button className="btn line" type="button" onClick={handleAddRow}>
        Adicionar linha
      </button>

      {validationMessage && (
        <div role="status" className="src" style={{ marginTop: 10 }}>
          {validationMessage}
        </div>
      )}

      <div className="bar2">
        <button className="btn ghost" type="button" onClick={onBackUpload}>
          Voltar
        </button>
        <button className="btn" type="button" onClick={handleConfirmClick}>
          {confirmLabel}
        </button>
      </div>
    </section>
  );
}
