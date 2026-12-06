import { useEffect, useState } from 'react';
import type { ShoppingItem } from '../types/shopping';
import {
  formatBRL,
  formatDecimalInput,
  itemSubtotal,
  parseNumber,
} from '../utils/format';

interface ShoppingItemRowProps {
  item: ShoppingItem;
  isOpen: boolean;
  onToggleCheck: () => void;
  onToggleOpen: () => void;
  onUpdate: (patch: Partial<ShoppingItem>) => void;
  onDelete: () => void;
}

export function ShoppingItemRow({
  item,
  isOpen,
  onToggleCheck,
  onToggleOpen,
  onUpdate,
  onDelete,
}: ShoppingItemRowProps) {
  const [nomeText, setNomeText] = useState(item.nome);
  const [marcaText, setMarcaText] = useState(item.marca ?? '');
  const [valorText, setValorText] = useState(() => formatDecimalInput(item.valor));
  const [qtdText, setQtdText] = useState(() => formatDecimalInput(item.qtd));
  const [unText, setUnText] = useState(item.un ?? '');
  const [maxText, setMaxText] = useState(() => formatDecimalInput(item.max));
  const [obsText, setObsText] = useState(item.obs ?? '');

  useEffect(() => {
    setNomeText(item.nome);
    setMarcaText(item.marca ?? '');
    setValorText(formatDecimalInput(item.valor));
    setQtdText(formatDecimalInput(item.qtd));
    setUnText(item.un ?? '');
    setMaxText(formatDecimalInput(item.max));
    setObsText(item.obs ?? '');
  }, [item.id, isOpen]);

  const metaParts = [item.marca, item.obs].filter(Boolean);
  const qtyLabel =
    item.qtd !== 1 || item.un ? `${item.qtd}${item.un ? ` ${item.un}` : ''}` : '';
  const isOverMax = item.valor != null && item.max != null && item.valor > item.max;

  return (
    <li className={`item ${item.ok ? 'done' : ''}`}>
      <div className="line">
        <button
          className="chk"
          type="button"
          aria-pressed={item.ok}
          aria-label={`Marcar ${item.nome}`}
          onClick={onToggleCheck}
        >
          ✓
        </button>

        <div className="body" onClick={onToggleOpen}>
          <div className="nm">{item.nome}</div>
          {metaParts.length > 0 && <div className="meta">{metaParts.join(', ')}</div>}
        </div>

        <div className="sub">
          {item.valor != null ? (
            <>
              <div className={`price${isOverMax ? ' over' : ''}`}>
                {formatBRL(itemSubtotal(item))}
              </div>
              {qtyLabel && (
                <div className="qty">
                  {qtyLabel} × {formatBRL(item.valor)}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="price">
                <span className="ph">+ valor</span>
              </div>
              {qtyLabel && <div className="qty">{qtyLabel}</div>}
            </>
          )}
          {item.max != null && (
            <div className={`qty${isOverMax ? ' over' : ''}`}>
              {isOverMax ? 'acima do máx. ' : 'máx. '}
              {formatBRL(item.max)}
            </div>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="panel">
          <label className="w">
            Nome
            <input
              data-f="nome"
              value={nomeText}
              onChange={(e) => {
                const v = e.target.value;
                setNomeText(v);
                if (v.trim()) onUpdate({ nome: v.trim() });
              }}
              onBlur={() => {
                if (!nomeText.trim()) setNomeText(item.nome);
              }}
            />
          </label>

          <label>
            Marca
            <input
              data-f="marca"
              value={marcaText}
              placeholder="Ex.: Tio João"
              onChange={(e) => {
                const v = e.target.value;
                setMarcaText(v);
                onUpdate({ marca: v.trim() || null });
              }}
            />
          </label>

          <label>
            Valor unitário (R$)
            <input
              data-f="valor"
              inputMode="decimal"
              value={valorText}
              placeholder="0,00"
              onChange={(e) => {
                const v = e.target.value;
                setValorText(v);
                onUpdate({ valor: parseNumber(v) });
              }}
              onBlur={() => setValorText(formatDecimalInput(item.valor))}
            />
          </label>

          <label>
            Quantidade
            <input
              data-f="qtd"
              inputMode="decimal"
              value={qtdText}
              onChange={(e) => {
                const v = e.target.value;
                setQtdText(v);
                const parsed = parseNumber(v);
                if (parsed && parsed > 0) onUpdate({ qtd: parsed });
              }}
              onBlur={() => {
                const parsed = parseNumber(qtdText) || 1;
                onUpdate({ qtd: parsed });
                setQtdText(formatDecimalInput(parsed));
              }}
            />
          </label>

          <label>
            Unidade
            <input
              data-f="un"
              value={unText}
              placeholder="kg, un, g"
              onChange={(e) => {
                const v = e.target.value;
                setUnText(v);
                onUpdate({ un: v.trim() || null });
              }}
            />
          </label>

          <label>
            Valor máx. (R$)
            <input
              data-f="max"
              inputMode="decimal"
              value={maxText}
              placeholder="0,00"
              onChange={(e) => {
                const v = e.target.value;
                setMaxText(v);
                onUpdate({ max: parseNumber(v) });
              }}
              onBlur={() => setMaxText(formatDecimalInput(item.max))}
            />
          </label>

          <label>
            Observação
            <input
              data-f="obs"
              value={obsText}
              placeholder="loja, tamanho"
              onChange={(e) => {
                const v = e.target.value;
                setObsText(v);
                onUpdate({ obs: v.trim() || null });
              }}
            />
          </label>

          <button className="del" type="button" onClick={onDelete}>
            Remover item
          </button>
        </div>
      )}
    </li>
  );
}
