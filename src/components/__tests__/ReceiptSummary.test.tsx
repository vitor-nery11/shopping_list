import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ShoppingItem } from '../../types/shopping';
import { ReceiptSummary } from '../ReceiptSummary';

const sampleItems: ShoppingItem[] = [
  {
    id: '1',
    nome: 'Arroz 5kg',
    cat: 'Mercearia',
    qtd: 1,
    un: null,
    marca: 'Tio João',
    valor: 30,
    max: null,
    obs: null,
    ok: true,
  },
  {
    id: '2',
    nome: 'Feijão',
    cat: 'Mercearia',
    qtd: 2,
    un: 'kg',
    marca: 'Camil',
    valor: 8.5,
    max: null,
    obs: null,
    ok: false,
  },
  {
    id: '3',
    nome: 'Tomate',
    cat: 'Hortifruti',
    qtd: 1,
    un: 'kg',
    marca: null,
    valor: null,
    max: null,
    obs: null,
    ok: false,
  },
];

describe('ReceiptSummary', () => {
  it('renders total estimado, já no carrinho, falta comprar, and unpriced item count', () => {
    render(<ReceiptSummary items={sampleItems} />);

    // Total: 30 + (2 * 8.5) = 47,00 | No carrinho: 30,00 | Falta: 17,00
    expect(screen.getByText(/47,00/)).toBeInTheDocument();
    expect(screen.getByText(/30,00/)).toBeInTheDocument();
    expect(screen.getByText(/17,00/)).toBeInTheDocument();
    expect(screen.getByText('1 de 3 itens')).toBeInTheDocument();
    expect(screen.getByText('1 sem valor')).toBeInTheDocument();
  });

  it('shows "Todos com valor" when every item has a price', () => {
    const allPriced = sampleItems.filter((item) => item.valor != null);
    render(<ReceiptSummary items={allPriced} />);

    expect(screen.getByText('1 de 2 itens')).toBeInTheDocument();
    expect(screen.getByText('Todos com valor')).toBeInTheDocument();
  });
});
