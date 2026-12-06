import type { DraftItem } from '../types/shopping';
import { uid } from '../utils/format';

export const STORAGE_KEY = 'lista-compras-v2';
export const API_KEY_STORAGE_KEY = 'lista-compras-gemini-api-key';

export const FALLBACK_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
] as const;

export const DEFAULT_GEMINI_MODEL =
  import.meta.env.VITE_GEMINI_MODEL?.trim() || FALLBACK_GEMINI_MODELS[0];

export const CATEGORIES = [
  'Hortifruti',
  'Mercearia',
  'Laticínios',
  'Carnes',
  'Padaria',
  'Bebidas',
  'Limpeza',
  'Higiene',
  'Outros',
] as const;

export const EXTRACTION_PROMPT =
  'Você receberá uma lista de compras, digitada ou escrita à mão. Ela pode ter vários blocos, cada um com um título (ex: "Lista de supermercado de maio", "Pro mês que tem", "Banco de memória"). Extraia os itens e responda SOMENTE com JSON válido, sem texto antes ou depois e sem blocos de código.\n' +
  'Formato: {"blocos":[{"titulo":string|null,"itens":[{"nome":string,"marca":string|null,"quantidade":number,"unidade":string|null,"valor":number|null,"valor_max":number|null,"observacao":string|null,"categoria":string|null}]}]}\n' +
  'Regras:\n' +
  '- Crie um bloco para cada título que aparece. Se não houver títulos, use um único bloco com titulo null.\n' +
  '- Se marca, valor, unidade ou observação não estiverem escritos, use null. Nunca invente.\n' +
  '- Se não houver quantidade, use 1.\n' +
  '- "valor" é o preço unitário em reais, como número (ex: 5.49). Formato brasileiro "1.234,50" vira 1234.50. Se houver faixa (ex: "9,50 a 10,00"), use o menor em "valor" e o maior em "valor_max".\n' +
  '- Textos como "máx. 3,00" ou "(máx 5,50)" indicam o preço máximo aceito: coloque em "valor_max".\n' +
  '- Use "observacao" para loja, tamanho ou detalhes entre parênteses (ex: "Atacadão", "500 g").\n' +
  '- Ignore setas, riscos, bolinhas, quadradinhos e anotações que não sejam produtos. Se uma linha estiver ilegível, inclua o item com o texto que conseguir ler.\n' +
  '- Para economizar espaço, omita os campos que forem null: inclua em cada item só o "nome" e o que estiver escrito.';

export function createBlankDraftItem(bloco: string | null = null): DraftItem {
  return {
    id: uid(),
    nome: '',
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

export function createDemoDraftItems(): DraftItem[] {
  const rows: Array<[string, string, number, string | null, string | null, number | null]> = [
    ['Tomate', 'Hortifruti', 1, 'kg', null, null],
    ['Banana prata', 'Hortifruti', 1, 'dúzia', null, 6.9],
    ['Arroz branco 5 kg', 'Mercearia', 1, null, 'Tio João', 28.9],
    ['Feijão carioca', 'Mercearia', 2, 'kg', 'Camil', 8.49],
    ['Macarrão espaguete', 'Mercearia', 2, null, null, null],
    ['Leite integral', 'Laticínios', 6, 'un', null, 5.49],
    ['Queijo mussarela', 'Laticínios', 300, 'g', null, null],
    ['Detergente', 'Limpeza', 3, 'un', 'Ypê', 2.79],
  ];

  return rows.map(([nome, cat, qtd, un, marca, valor]) => ({
    id: uid(),
    nome,
    cat,
    qtd,
    un,
    marca,
    valor,
    max: null,
    obs: null,
    bloco: null,
    on: true,
  }));
}
