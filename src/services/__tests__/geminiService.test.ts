import { describe, expect, it } from 'vitest';
import type { DraftItem } from '../../types/shopping';
import {
  dedupeDraftItems,
  getFriendlyErrorMessage,
  parseAIResponse,
} from '../geminiService';

function makeDraft(nome: string, bloco: string | null = null): DraftItem {
  return {
    id: nome,
    nome,
    marca: null,
    qtd: 1,
    un: null,
    valor: null,
    max: null,
    obs: null,
    cat: null,
    bloco,
    on: true,
  };
}

describe('geminiService parsing, deduplication and errors', () => {
  describe('parseAIResponse', () => {
    it('parses multi-block JSON wrapped in markdown code fences', () => {
      const raw = `\`\`\`json
      {
        "blocos": [
          {
            "titulo": "Lista de Maio",
            "itens": [
              {
                "nome": "Macarrão",
                "marca": "Vitarella",
                "quantidade": 2,
                "unidade": "pct",
                "valor": "3,29",
                "valor_max": "4,00",
                "observacao": "Atacadão",
                "categoria": "Mercearia"
              },
              {
                "nome": "   "
              }
            ]
          },
          {
            "titulo": "Pro mês que vem",
            "itens": [
              { "nome": "Cacau em pó" }
            ]
          }
        ]
      }
      \`\`\``;

      const items = parseAIResponse(raw, false);

      expect(items).toHaveLength(2);
      expect(items[0]).toMatchObject({
        nome: 'Macarrão',
        marca: 'Vitarella',
        qtd: 2,
        un: 'pct',
        valor: 3.29,
        max: 4,
        obs: 'Atacadão',
        cat: 'Mercearia',
        bloco: 'Lista de Maio',
        on: true,
      });
      expect(items[1]).toMatchObject({
        nome: 'Cacau em pó',
        qtd: 1,
        valor: null,
        max: null,
        bloco: 'Pro mês que vem',
      });
    });

    it('supports legacy flat "itens" format', () => {
      const raw = JSON.stringify({
        itens: [{ nome: 'Leite integral', quantidade: 6, valor: 5.49 }],
      });

      const items = parseAIResponse(raw, false);
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        nome: 'Leite integral',
        qtd: 6,
        valor: 5.49,
        bloco: null,
      });
    });

    it('throws "trunc" error code when truncated JSON fails to parse', () => {
      expect(() => parseAIResponse('{"blocos":[{"itens":[{"nome":"Arroz"', true)).toThrow(
        expect.objectContaining({ code: 'trunc' })
      );
    });

    it('throws "parse" error code when JSON does not match expected schema', () => {
      expect(() => parseAIResponse('{"foo":"bar"}', false)).toThrow(
        expect.objectContaining({ code: 'parse' })
      );
      expect(() => parseAIResponse('texto sem json', false)).toThrow(
        expect.objectContaining({ code: 'parse' })
      );
    });
  });

  describe('dedupeDraftItems', () => {
    it('removes overlapping items present in the last 5 collected items (case-insensitive)', () => {
      const existing = [
        makeDraft('Arroz', 'Maio'),
        makeDraft('Feijão', 'Maio'),
        makeDraft('Café', 'Maio'),
      ];
      const incoming = [
        makeDraft('café', 'Maio'),
        makeDraft('Açúcar', 'Maio'),
        makeDraft('Café', 'Junho'), // bloco diferente deve permanecer
      ];

      const result = dedupeDraftItems(existing, incoming);
      expect(result.map((i) => `${i.bloco}:${i.nome}`)).toEqual([
        'Maio:Açúcar',
        'Junho:Café',
      ]);
    });

    it('only checks the overlap window (default 5)', () => {
      const existing = [
        makeDraft('Item 1'),
        makeDraft('Item 2'),
        makeDraft('Item 3'),
        makeDraft('Item 4'),
        makeDraft('Item 5'),
        makeDraft('Item 6'),
      ];
      const incoming = [makeDraft('Item 1'), makeDraft('Item 6')];

      const result = dedupeDraftItems(existing, incoming);
      expect(result.map((i) => i.nome)).toEqual(['Item 1']);
    });
  });

  describe('getFriendlyErrorMessage', () => {
    it('maps known HTTP and Gemini errors to clear Portuguese messages', () => {
      expect(getFriendlyErrorMessage({ code: 'no_api_key' })).toContain('API do Gemini');
      expect(getFriendlyErrorMessage(new Error('401 invalid api key'))).toContain(
        'chave da API'
      );
      expect(
        getFriendlyErrorMessage(new Error('{"error":{"code":404,"message":"not found"}}'))
      ).toContain('modelo do Gemini');
      expect(
        getFriendlyErrorMessage(
          new Error(
            '{"error":{"code":503,"message":"This model is currently experiencing high demand"}}'
          )
        )
      ).toContain('503');
      expect(getFriendlyErrorMessage(new Error('429 RESOURCE_EXHAUSTED'))).toContain(
        'cota'
      );
      expect(getFriendlyErrorMessage(new Error('Failed to fetch'))).toContain('conexão');
    });
  });
});
