import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { z } from 'zod';
import {
  DEFAULT_GEMINI_MODEL,
  EXTRACTION_PROMPT,
  FALLBACK_GEMINI_MODELS,
} from '../constants/shopping';
import type { DraftItem } from '../types/shopping';
import {
  blobToBase64,
  detectFileKind,
  readTextFile,
  sliceImageToStrips,
  type Base64Part,
} from '../utils/fileProcessing';
import { normalizeString, parseNumber, uid } from '../utils/format';
import { resolveGeminiApiKey } from './storage';

const MAX_INLINE_PDF_BYTES = 20 * 1024 * 1024; // 20 MB (limite inline da API Gemini)
const IMAGES_PER_BATCH = 4;
const DEPRECATED_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
]);

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    blocos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          titulo: { type: Type.STRING, nullable: true },
          itens: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                nome: { type: Type.STRING },
                marca: { type: Type.STRING, nullable: true },
                quantidade: { type: Type.NUMBER, nullable: true },
                unidade: { type: Type.STRING, nullable: true },
                valor: { type: Type.NUMBER, nullable: true },
                valor_max: { type: Type.NUMBER, nullable: true },
                observacao: { type: Type.STRING, nullable: true },
                categoria: { type: Type.STRING, nullable: true },
              },
              required: ['nome'],
            },
          },
        },
        required: ['itens'],
      },
    },
  },
  required: ['blocos'],
};

class ExtractionError extends Error {
  code: string;

  constructor(code: string, message?: string) {
    super(message || code);
    this.code = code;
  }
}

export function getFriendlyErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  const messages: Record<string, string> = {
    no_api_key:
      'A chave da API do Gemini não está configurada no arquivo .env (VITE_GEMINI_API_KEY). Configure-a internamente ou teste com a lista de exemplo.',
    unsupported_format:
      'Formato não aceito. Envie um PDF, uma foto (JPG ou PNG) ou um arquivo .txt.',
    pdf_too_large:
      'O PDF é maior que 20 MB. Tente compactar o arquivo ou enviar fotos das páginas.',
    empty:
      'Não encontrei itens nesse conteúdo. Tente outro arquivo ou comece uma lista em branco.',
    parse:
      'A IA respondeu em um formato inesperado. Envie o arquivo de novo.',
    trunc:
      'A resposta da IA veio cortada por ser muito longa. Tente enviar menos páginas por vez.',
    imgfail:
      'Não consegui abrir essa foto. Tente enviar em JPG ou PNG.',
    invalid_api_key:
      'A chave da API do Gemini parece inválida ou sem permissão. Verifique VITE_GEMINI_API_KEY no arquivo .env e tente novamente.',
    model_unavailable:
      'O modelo do Gemini configurado não está disponível para esta conta. Verifique VITE_GEMINI_MODEL no arquivo .env.',
    model_overloaded:
      'Os servidores do Gemini estão temporariamente com alta demanda (erro 503). Aguarde alguns segundos e tente novamente.',
    rate_limited:
      'Muitas leituras seguidas ou limite de cota da API atingido. Aguarde um instante e tente de novo.',
    network:
      'Não foi possível conectar à API do Gemini. Verifique sua conexão com a internet.',
  };

  if (code && messages[code]) {
    return messages[code];
  }

  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const lower = rawMsg.toLowerCase();

  if (
    lower.includes('api key') ||
    lower.includes('api_key') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return messages.invalid_api_key;
  }
  if (
    lower.includes('no longer available') ||
    lower.includes('not found') ||
    lower.includes('"code":404')
  ) {
    return messages.model_unavailable;
  }
  if (
    lower.includes('503') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('"status":"unavailable"') ||
    lower.includes('service unavailable')
  ) {
    return messages.model_overloaded;
  }
  if (
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate') ||
    lower.includes('resource_exhausted')
  ) {
    return messages.rate_limited;
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return messages.network;
  }

  return (
    'Não consegui ler esse conteúdo. Se for um PDF, confira se ele não tem senha e tente de novo.' +
    (rawMsg ? ` (${rawMsg.slice(0, 120)})` : '')
  );
}

function isModelUnavailableError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('404') ||
    msg.includes('not_found') ||
    msg.includes('not found') ||
    msg.includes('no longer available') ||
    msg.includes('deprecated')
  );
}

function isTransientOverloadError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('unavailable')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getCandidateModels(): string[] {
  const ordered: string[] = [];
  if (DEFAULT_GEMINI_MODEL && !DEPRECATED_MODELS.has(DEFAULT_GEMINI_MODEL)) {
    ordered.push(DEFAULT_GEMINI_MODEL);
  }
  for (const fallback of FALLBACK_GEMINI_MODELS) {
    if (!ordered.includes(fallback)) {
      ordered.push(fallback);
    }
  }
  return ordered;
}

const rawAIItemSchema = z.object({
  nome: z.unknown().optional(),
  marca: z.unknown().optional(),
  quantidade: z.unknown().optional(),
  unidade: z.unknown().optional(),
  valor: z.unknown().optional(),
  valor_max: z.unknown().optional(),
  observacao: z.unknown().optional(),
  categoria: z.unknown().optional(),
});

const rawAIBlockSchema = z.object({
  titulo: z.unknown().optional(),
  itens: z.array(rawAIItemSchema).optional(),
});

const rawAIResponseSchema = z
  .object({
    blocos: z.array(rawAIBlockSchema).optional(),
    itens: z.array(rawAIItemSchema).optional(),
  })
  .refine((val) => Array.isArray(val.blocos) || Array.isArray(val.itens), {
    message: 'Resposta deve conter blocos ou itens',
  });

export function dedupeDraftItems(
  existingItems: DraftItem[],
  incomingItems: DraftItem[],
  overlapWindow = 5
): DraftItem[] {
  const tail = existingItems.slice(-overlapWindow);
  return incomingItems.filter(
    (candidate) =>
      !tail.some(
        (existing) =>
          (existing.bloco || '') === (candidate.bloco || '') &&
          existing.nome.toLowerCase() === candidate.nome.toLowerCase()
      )
  );
}

export function parseAIResponse(rawText: string, truncated: boolean): DraftItem[] {
  const cleaned = String(rawText || '').replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start < 0 || end < start) {
    throw new ExtractionError(truncated ? 'trunc' : 'parse');
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new ExtractionError(truncated ? 'trunc' : 'parse');
  }

  const validated = rawAIResponseSchema.safeParse(rawJson);
  if (!validated.success) {
    throw new ExtractionError(truncated ? 'trunc' : 'parse');
  }

  const parsed = validated.data;
  const blocks = Array.isArray(parsed.blocos)
    ? parsed.blocos
    : [{ titulo: null, itens: parsed.itens ?? [] }];

  return blocks
    .flatMap((block) => {
      const blockTitle = normalizeString(block.titulo);
      const rawItems = Array.isArray(block.itens) ? block.itens : [];
      return rawItems.map((item) => ({
        id: uid(),
        nome: normalizeString(item.nome) || '',
        marca: normalizeString(item.marca),
        qtd: parseNumber(item.quantidade) || 1,
        un: normalizeString(item.unidade),
        valor: parseNumber(item.valor),
        max: parseNumber(item.valor_max),
        obs: normalizeString(item.observacao),
        cat: normalizeString(item.categoria),
        bloco: blockTitle,
        on: true,
      }));
    })
    .filter((item) => Boolean(item.nome));
}

async function callGemini(
  ai: GoogleGenAI,
  prompt: string,
  attachments: Base64Part[] = [],
  onStatus?: (message: string) => void
): Promise<{ text: string; truncated: boolean }> {
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [
    ...attachments.map((att) => ({
      inlineData: { mimeType: att.mimeType, data: att.data },
    })),
    { text: prompt },
  ];

  const models = getCandidateModels();
  let lastError: unknown = null;

  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      });

      const finishReason = response.candidates?.[0]?.finishReason;
      const truncated = finishReason === 'MAX_TOKENS';
      const text = response.text || '';

      return { text, truncated };
    } catch (err) {
      lastError = err;
      const hasNextModel = i < models.length - 1;

      if (isModelUnavailableError(err) && hasNextModel) {
        continue;
      }

      if (isTransientOverloadError(err)) {
        if (hasNextModel) {
          onStatus?.('Servidor com alta demanda, tentando modelo alternativo…');
          await sleep(600);
          continue;
        }
        // Último modelo também sobrecarregado: faz 1 tentativa extra após breve espera
        onStatus?.('Alta demanda na IA, tentando mais uma vez…');
        await sleep(1500);
        const retryResponse = await ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
          },
        });
        const finishReason = retryResponse.candidates?.[0]?.finishReason;
        return {
          text: retryResponse.text || '',
          truncated: finishReason === 'MAX_TOKENS',
        };
      }

      throw err;
    }
  }

  throw lastError ?? new ExtractionError('model_unavailable');
}

export interface AnalyzeFileOptions {
  onStatus?: (message: string) => void;
}

export async function analyzeShoppingFile(
  file: File,
  options: AnalyzeFileOptions = {}
): Promise<DraftItem[]> {
  const { onStatus } = options;
  const kind = detectFileKind(file);

  if (!kind) {
    throw new ExtractionError('unsupported_format');
  }

  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new ExtractionError('no_api_key');
  }

  const ai = new GoogleGenAI({ apiKey });
  onStatus?.('Lendo o conteúdo…');

  if (kind === 'text') {
    const text = await readTextFile(file);
    if (!text.trim()) {
      throw new ExtractionError('empty');
    }

    onStatus?.('A IA está identificando os itens…');
    const prompt = `${EXTRACTION_PROMPT}\n\nTexto da lista:\n${text}`;
    const result = await callGemini(ai, prompt, [], onStatus);
    const items = parseAIResponse(result.text, result.truncated);
    if (!items.length) throw new ExtractionError('empty');
    return items;
  }

  if (kind === 'pdf') {
    if (file.size > MAX_INLINE_PDF_BYTES) {
      throw new ExtractionError('pdf_too_large');
    }

    const pdfBase64 = await blobToBase64(file);
    onStatus?.('A IA está analisando o PDF…');
    const prompt = `${EXTRACTION_PROMPT}\n\nA lista está no arquivo PDF anexo (pode conter texto digitado ou páginas escaneadas/manuscritas).`;
    const result = await callGemini(
      ai,
      prompt,
      [{ mimeType: 'application/pdf', data: pdfBase64 }],
      onStatus
    );
    const items = parseAIResponse(result.text, result.truncated);
    if (!items.length) throw new ExtractionError('empty');
    return items;
  }

  // Imagem (foto manuscrita, print longo, etc.)
  const strips = await sliceImageToStrips(file);
  const totalBatches = Math.ceil(strips.length / IMAGES_PER_BATCH);
  const basePrompt =
    EXTRACTION_PROMPT +
    '\n\nA lista está nas imagens anexas.' +
    (strips.length > 1
      ? ' São faixas consecutivas da mesma página, de cima para baixo, com um pouco de sobreposição. Não repita itens que aparecem em duas faixas.'
      : '');

  const collected: DraftItem[] = [];
  let prevBlock: string | null = null;

  for (let batch = 0; batch < totalBatches; batch++) {
    onStatus?.(
      totalBatches > 1
        ? `A IA está lendo a parte ${batch + 1} de ${totalBatches}…`
        : 'A IA está identificando os itens…'
    );

    const continuationHint = prevBlock
      ? ` Esta é a parte ${batch + 1} de ${totalBatches}, continuação das anteriores. O último bloco da parte anterior se chamava "${prevBlock}": se os primeiros itens desta parte não tiverem um título acima deles, coloque-os nesse bloco.`
      : '';

    const slice = strips.slice(
      batch * IMAGES_PER_BATCH,
      (batch + 1) * IMAGES_PER_BATCH
    );

    const result = await callGemini(
      ai,
      basePrompt + continuationHint,
      slice,
      onStatus
    );
    const parsed = parseAIResponse(result.text, result.truncated);

    // Deduplica itens repetidos na faixa de sobreposição (comparando com os últimos 5 itens)
    const deduped = dedupeDraftItems(collected, parsed);

    if (deduped.length > 0) {
      prevBlock = deduped[deduped.length - 1].bloco || prevBlock;
    }

    collected.push(...deduped);
  }

  if (!collected.length) {
    throw new ExtractionError('empty');
  }

  return collected;
}
