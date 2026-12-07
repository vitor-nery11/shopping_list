import type { ShoppingItem } from '../types/shopping';
import { formatBRL, itemSubtotal } from '../utils/format';

interface ReceiptSummaryProps {
  items: ShoppingItem[];
}

export function ReceiptSummary({ items }: ReceiptSummaryProps) {
  const checkedItems = items.filter((item) => item.ok);
  const total = items.reduce((sum, item) => sum + itemSubtotal(item), 0);
  const inCart = checkedItems.reduce((sum, item) => sum + itemSubtotal(item), 0);
  const remaining = total - inCart;
  const withoutPrice = items.filter((item) => item.valor == null).length;
  const progressPercent =
    items.length > 0 ? (checkedItems.length / items.length) * 100 : 0;

  return (
    <section className="receipt" aria-label="Resumo">
      <div className="row big-row">
        <span>Total estimado</span>
        <b>{formatBRL(total)}</b>
      </div>
      <hr className="sep" />
      <div className="receipt-grid">
        <div className="receipt-stat">
          <span>Já no carrinho</span>
          <b>{formatBRL(inCart)}</b>
        </div>
        <div className="receipt-stat">
          <span>Falta comprar</span>
          <b>{formatBRL(remaining)}</b>
        </div>
      </div>
      <div className="track">
        <div className="bar-fill" style={{ width: `${progressPercent}%` }} />
      </div>
      <div className="foot">
        <span>
          {checkedItems.length} de {items.length} itens
        </span>
        <span>{withoutPrice ? `${withoutPrice} sem valor` : 'Todos com valor'}</span>
      </div>
    </section>
  );
}
