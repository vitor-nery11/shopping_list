import { describe, expect, it } from 'vitest';
import {
  fileNameToListTitle,
  formatBRL,
  formatDecimalInput,
  formatMonthLabel,
  isUuid,
  itemSubtotal,
  listTotal,
  monthKey,
  normalizeString,
  parseNumber,
  uid,
} from '../format';

describe('format & financial utilities', () => {
  describe('parseNumber', () => {
    it('parses Brazilian currency strings with thousands and comma decimals', () => {
      expect(parseNumber('1.234,50')).toBe(1234.5);
      expect(parseNumber('R$ 5,49')).toBe(5.49);
      expect(parseNumber('  R$ 28,90  ')).toBe(28.9);
      expect(parseNumber('0,00')).toBe(0);
    });

    it('parses standard numeric inputs and dot decimals', () => {
      expect(parseNumber(10.5)).toBe(10.5);
      expect(parseNumber('9.99')).toBe(9.99);
      expect(parseNumber(0)).toBe(0);
    });

    it('rejects negative, empty, and non-numeric values', () => {
      expect(parseNumber('-5,00')).toBeNull();
      expect(parseNumber('')).toBeNull();
      expect(parseNumber('   ')).toBeNull();
      expect(parseNumber(null)).toBeNull();
      expect(parseNumber(undefined)).toBeNull();
      expect(parseNumber('abc')).toBeNull();
    });
  });

  describe('itemSubtotal and listTotal', () => {
    it('calculates exact subtotals and ignores items without price', () => {
      expect(itemSubtotal({ qtd: 2, valor: 8.49 })).toBeCloseTo(16.98, 2);
      expect(itemSubtotal({ qtd: 0.5, valor: 30 })).toBeCloseTo(15, 2);
      expect(itemSubtotal({ qtd: 3, valor: null })).toBe(0);
    });

    it('sums totals across mixed priced and unpriced items', () => {
      const total = listTotal({
        itens: [
          {
            id: '1',
            nome: 'Arroz',
            cat: 'Mercearia',
            qtd: 1,
            un: null,
            marca: 'Tio João',
            valor: 28.9,
            max: null,
            obs: null,
            ok: false,
          },
          {
            id: '2',
            nome: 'Feijão',
            cat: 'Mercearia',
            qtd: 2,
            un: 'kg',
            marca: 'Camil',
            valor: 8.49,
            max: null,
            obs: null,
            ok: true,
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
        ],
      });

      expect(total).toBeCloseTo(45.88, 2);
    });
  });

  describe('formatting helpers', () => {
    it('formats BRL currency and decimal input values', () => {
      expect(formatBRL(28.9)).toMatch(/R\$\s*28,90/);
      expect(formatDecimalInput(5.49)).toBe('5,49');
      expect(formatDecimalInput(null)).toBe('');
    });

    it('normalizes nullable and literal "null" strings', () => {
      expect(normalizeString('  Camil  ')).toBe('Camil');
      expect(normalizeString('null')).toBeNull();
      expect(normalizeString('NULL')).toBeNull();
      expect(normalizeString('   ')).toBeNull();
      expect(normalizeString(undefined)).toBeNull();
    });

    it('extracts readable titles from uploaded file names', () => {
      expect(fileNameToListTitle('lista-supermercado_maio.pdf')).toBe(
        'lista supermercado maio'
      );
      expect(fileNameToListTitle('foto_lista.jpg')).toBe('foto lista');
      expect(fileNameToListTitle('lista em branco')).toBe('');
    });

    it('computes month keys and Portuguese labels', () => {
      expect(monthKey('2026-05-15T12:00:00.000Z')).toBe('2026-05');
      expect(monthKey('invalid-date')).toBe('0000-00');
      expect(formatMonthLabel('2026-05')).toMatch(/^Maio de 2026$/i);
      expect(formatMonthLabel('0000-00')).toBe('Sem data');
    });

    it('generates valid UUID v4 strings compatible with PostgreSQL', () => {
      const id1 = uid();
      const id2 = uid();
      expect(isUuid(id1)).toBe(true);
      expect(isUuid(id2)).toBe(true);
      expect(id1).not.toBe(id2);
      expect(isUuid('not-a-uuid')).toBe(false);
    });
  });
});
