import { describe, expect, it } from 'vitest';
import type { ShoppingItem, ShoppingList } from '../../types/shopping';
import { compactEnqueue, enqueueMutation, loadQueue, saveQueue } from '../offlineQueue';

function makeItem(
  id: string,
  nome: string,
  overrides: Partial<ShoppingItem> = {}
): ShoppingItem {
  return {
    id,
    nome,
    cat: 'Mercearia',
    qtd: 1,
    un: null,
    marca: null,
    valor: null,
    max: null,
    obs: null,
    ok: false,
    ...overrides,
  };
}

function makeList(id: string, nome: string, itens: ShoppingItem[] = []): ShoppingList {
  return {
    id,
    nome,
    src: '',
    criada: '2026-05-01T12:00:00.000Z',
    itens,
  };
}

describe('offlineQueue coalescing & race-condition safety', () => {
  it('merges consecutive update_item mutations for the same item into one', () => {
    let queue = compactEnqueue(
      [],
      { type: 'update_item', listId: 'l1', itemId: 'i1', patch: { ok: true } },
      new Set()
    );
    queue = compactEnqueue(
      queue,
      { type: 'update_item', listId: 'l1', itemId: 'i1', patch: { valor: 9.5 } },
      new Set()
    );

    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      type: 'update_item',
      itemId: 'i1',
      patch: { ok: true, valor: 9.5 },
    });
  });

  it('folds update_item into a pending add_item and cancels both on delete_item', () => {
    let queue = compactEnqueue(
      [],
      { type: 'add_item', listId: 'l1', item: makeItem('i1', 'Café') },
      new Set()
    );
    queue = compactEnqueue(
      queue,
      {
        type: 'update_item',
        listId: 'l1',
        itemId: 'i1',
        patch: { valor: 21.9, ok: true },
      },
      new Set()
    );

    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      type: 'add_item',
      item: { id: 'i1', nome: 'Café', valor: 21.9, ok: true },
    });

    // Deletar um item que nunca saiu da fila cancela tudo (zero chamadas à rede)
    queue = compactEnqueue(
      queue,
      { type: 'delete_item', listId: 'l1', itemId: 'i1' },
      new Set()
    );
    expect(queue).toHaveLength(0);
  });

  it('folds rename_list and update_item into pending create_lists and cancels on delete_list', () => {
    const list = makeList('l1', 'Maio', [makeItem('i1', 'Arroz')]);
    let queue = compactEnqueue([], { type: 'create_lists', lists: [list] }, new Set());

    queue = compactEnqueue(
      queue,
      { type: 'rename_list', listId: 'l1', nome: 'Supermercado Maio' },
      new Set()
    );
    queue = compactEnqueue(
      queue,
      { type: 'update_item', listId: 'l1', itemId: 'i1', patch: { valor: 28.9 } },
      new Set()
    );

    expect(queue).toHaveLength(1);
    expect(queue[0].type).toBe('create_lists');
    if (queue[0].type === 'create_lists') {
      expect(queue[0].lists[0].nome).toBe('Supermercado Maio');
      expect(queue[0].lists[0].itens[0].valor).toBe(28.9);
    }

    queue = compactEnqueue(queue, { type: 'delete_list', listId: 'l1' }, new Set());
    expect(queue).toHaveLength(0);
  });

  it('never mutates or drops in-flight locked entries during concurrent edits', () => {
    const initial = compactEnqueue(
      [],
      { type: 'update_item', listId: 'l1', itemId: 'i1', patch: { valor: 5 } },
      new Set()
    );
    const inFlightId = initial[0].id;
    const locked = new Set([inFlightId]);

    // Nova edição enquanto `initial[0]` está em voo na rede
    const next = compactEnqueue(
      initial,
      { type: 'update_item', listId: 'l1', itemId: 'i1', patch: { valor: 5.5 } },
      locked
    );

    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({ id: inFlightId, patch: { valor: 5 } });
    expect(next[1]).toMatchObject({ patch: { valor: 5.5 } });

    // Se deletar um item cujo add_item está em voo, deve manter o add_item em voo e enfileirar delete_item
    const adding = compactEnqueue(
      [],
      { type: 'add_item', listId: 'l1', item: makeItem('i2', 'Feijão') },
      new Set()
    );
    const lockedAdd = new Set([adding[0].id]);
    const afterDelete = compactEnqueue(
      adding,
      { type: 'delete_item', listId: 'l1', itemId: 'i2' },
      lockedAdd
    );

    expect(afterDelete).toHaveLength(2);
    expect(afterDelete[0].type).toBe('add_item');
    expect(afterDelete[1]).toMatchObject({ type: 'delete_item', itemId: 'i2' });
  });

  it('unchecks pending add_item and update_item mutations on uncheck_all', () => {
    let queue = compactEnqueue(
      [],
      { type: 'add_item', listId: 'l1', item: makeItem('i1', 'Leite', { ok: true }) },
      new Set()
    );
    queue = compactEnqueue(queue, { type: 'uncheck_all', listId: 'l1' }, new Set());

    expect(queue).toHaveLength(2);
    if (queue[0].type === 'add_item') {
      expect(queue[0].item.ok).toBe(false);
    }
    expect(queue[1].type).toBe('uncheck_all');
  });

  it('persists and reloads user queue cleanly in localStorage', () => {
    enqueueMutation('user-1', { type: 'rename_list', listId: 'l1', nome: 'Abril' });
    expect(loadQueue('user-1')).toHaveLength(1);
    expect(loadQueue('user-2')).toHaveLength(0);

    saveQueue('user-1', []);
    expect(loadQueue('user-1')).toHaveLength(0);
  });
});
