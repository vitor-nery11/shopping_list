import { useEffect, useRef, useState } from 'react';
import type { DraftItem } from '../types/shopping';
import { formatDecimalInput, normalizeString, parseNumber } from '../utils/format';

interface ReviewItemCardProps {
  item: DraftItem;
  autoFocusName?: boolean;
  onChange: (patch: Partial<DraftItem>) => void;
  onRemove: () => void;
}

export function ReviewItemCard({
  item,
  autoFocusName = false,
  onChange,
  onRemove,
}: ReviewItemCardProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [valorText, setValorText] = useState(() => formatDecimalInput(item.valor));
  const [qtdText, setQtdText] = useState(() => formatDecimalInput(item.qtd));
  const [maxText, setMaxText] = useState(() => formatDecimalInput(item.max));

  useEffect(() => {
    if (autoFocusName) {
      nameRef.current?.focus();
    }
  }, [autoFocusName]);

  return (
    <div className={`rv ${item.on ? '' : 'off'}`}>
      <label className="inc w">
        <input
          type="checkbox"
          data-f="on"
          checked={item.on}
          onChange={(e) => onChange({ on: e.target.checked })}
        />
        Incluir na lista
      </label>

      <label className="w">
        Nome
        <input
          ref={nameRef}
          data-f="nome"
          value={item.nome}
          onChange={(e) => onChange({ nome: e.target.value })}
        />
      </label>

      <label>
        Marca
        <input
          data-f="marca"
          value={item.marca ?? ''}
          placeholder="não informada"
          onChange={(e) => onChange({ marca: e.target.value || null })}
          onBlur={(e) => onChange({ marca: normalizeString(e.target.value) })}
        />
      </label>

      <label>
        Valor unitário (R$)
        <input
          data-f="valor"
          inputMode="decimal"
          value={valorText}
          placeholder="não informado"
          onChange={(e) => {
            const v = e.target.value;
            setValorText(v);
            onChange({ valor: parseNumber(v) });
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
            if (parsed && parsed > 0) onChange({ qtd: parsed });
          }}
          onBlur={() => {
            const parsed = parseNumber(qtdText) || 1;
            onChange({ qtd: parsed });
            setQtdText(formatDecimalInput(parsed));
          }}
        />
      </label>

      <label>
        Unidade
        <input
          data-f="un"
          value={item.un ?? ''}
          placeholder="kg, un, g"
          onChange={(e) => onChange({ un: e.target.value || null })}
          onBlur={(e) => onChange({ un: normalizeString(e.target.value) })}
        />
      </label>

      <label>
        Valor máx. (R$)
        <input
          data-f="max"
          inputMode="decimal"
          value={maxText}
          placeholder="não informado"
          onChange={(e) => {
            const v = e.target.value;
            setMaxText(v);
            onChange({ max: parseNumber(v) });
          }}
          onBlur={() => setMaxText(formatDecimalInput(item.max))}
        />
      </label>

      <label>
        Observação
        <input
          data-f="obs"
          value={item.obs ?? ''}
          placeholder="loja, tamanho"
          onChange={(e) => onChange({ obs: e.target.value || null })}
          onBlur={(e) => onChange({ obs: normalizeString(e.target.value) })}
        />
      </label>

      <label className="w">
        Categoria
        <input
          data-f="cat"
          list="cats"
          value={item.cat ?? ''}
          placeholder="Outros"
          onChange={(e) => onChange({ cat: e.target.value || null })}
          onBlur={(e) => onChange({ cat: normalizeString(e.target.value) })}
        />
      </label>

      <button className="del" type="button" onClick={onRemove}>
        Remover linha
      </button>
    </div>
  );
}
