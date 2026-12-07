export type SupportedFileKind = 'pdf' | 'image' | 'text';

export interface Base64Part {
  mimeType: string;
  data: string;
}

export function detectFileKind(file: File): SupportedFileKind | null {
  if (file.type === 'text/plain' || /\.(txt|md)$/i.test(file.name)) {
    return 'text';
  }
  if (/^image\//.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    return 'image';
  }
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    return 'pdf';
  }
  return null;
}

export async function readTextFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo em base64.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Divide imagens muito longas (ex: fotos verticais de listas extensas ou prints)
 * em faixas horizontais com 8% de sobreposição para preservar legibilidade de texto manuscrito.
 */
export async function sliceImageToStrips(file: File): Promise<Base64Part[]> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    const err = new Error('Falha ao decodificar imagem.') as Error & { code: string };
    err.code = 'imgfail';
    throw err;
  }

  try {
    const targetWidth = Math.min(bmp.width, 1200);
    const scale = targetWidth / bmp.width;
    const targetHeight = Math.round(bmp.height * scale);

    const stripHeight = Math.max(
      Math.round(1.2e6 / targetWidth),
      Math.ceil(targetHeight / 11)
    );
    const overlap = Math.round(stripHeight * 0.08);
    const count =
      targetHeight <= stripHeight
        ? 1
        : Math.ceil((targetHeight - overlap) / (stripHeight - overlap));

    const parts: Base64Part[] = [];
    const maxStrips = Math.min(count, 12);

    for (let i = 0; i < maxStrips; i++) {
      const y =
        targetHeight <= stripHeight
          ? 0
          : Math.min(i * (stripHeight - overlap), targetHeight - stripHeight);
      const height = Math.min(stripHeight, targetHeight - y);

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const err = new Error('Canvas 2D indisponível.') as Error & { code: string };
        err.code = 'imgfail';
        throw err;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, height);
      ctx.drawImage(
        bmp,
        0,
        y / scale,
        bmp.width,
        height / scale,
        0,
        0,
        targetWidth,
        height
      );

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.9)
      );

      if (!blob) {
        const err = new Error('Falha ao gerar faixa da imagem.') as Error & {
          code: string;
        };
        err.code = 'imgfail';
        throw err;
      }

      parts.push({
        mimeType: 'image/jpeg',
        data: await blobToBase64(blob),
      });
    }

    return parts;
  } finally {
    bmp.close();
  }
}
