import { NextRequest } from 'next/server';
import mammoth from 'mammoth';
import { createLogger } from '@/lib/logger';
import { apiError, apiSuccess } from '@/lib/server/api-response';

const log = createLogger('ParseFile');

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;

function getFileType(filename: string): 'word' | 'image' | 'unknown' {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['docx', 'doc'].includes(ext)) return 'word';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image';
  return 'unknown';
}

function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const mimeMap: Record<string, string> = {
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    doc: 'application/msword',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    svg: 'image/svg+xml',
  };
  return mimeMap[ext] || 'application/octet-stream';
}

async function parseWordDoc(buffer: Buffer): Promise<{ text: string; images: string[] }> {
  const result = await mammoth.convertToHtml({ buffer: Buffer.from(buffer) });
  const html = result.value;

  const images: string[] = [];
  const text = html
    .replace(/<img[^>]*>/gi, (match) => {
      const srcMatch = match.match(/src="([^"]+)"/);
      if (srcMatch) {
        images.push(srcMatch[1]);
      }
      return '';
    })
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\n\s*\n/g, '\n')
    .trim();

  const warnings = result.messages
    .filter((m) => m.type === 'warning')
    .map((m) => m.message);

  if (warnings.length > 0) {
    log.warn('[Word] Parsing warnings:', warnings);
  }

  return { text, images };
}

async function parseImage(buffer: Buffer, filename: string): Promise<{ text: string; images: string[] }> {
  const mimeType = getMimeType(filename);
  const base64 = buffer.toString('base64');
  const dataUrl = `data:${mimeType};base64,${base64}`;

  return {
    text: `[Image file: ${filename}]`,
    images: [dataUrl],
  };
}

export async function POST(req: NextRequest) {
  let fileName: string | undefined;
  try {
    const contentType = req.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return apiError(
        'INVALID_REQUEST',
        400,
        `Invalid Content-Type: expected multipart/form-data, got "${contentType}"`,
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'No file provided');
    }

    fileName = file.name;

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return apiError('FILE_TOO_LARGE', 400, 'File too large. Maximum size is 50MB');
    }

    const fileType = getFileType(fileName);
    if (fileType === 'unknown') {
      return apiError(
        'UNSUPPORTED_FILE_TYPE',
        400,
        `Unsupported file type: ${fileName}. Supported types: PDF, Word (.docx), and images (.png, .jpg, .gif, .webp)`,
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let text: string;
    let images: string[];

    if (fileType === 'word') {
      log.info(`[ParseFile] Parsing Word document: ${fileName} (${file.size} bytes)`);
      const result = await parseWordDoc(buffer);
      text = result.text;
      images = result.images;
    } else {
      log.info(`[ParseFile] Processing image: ${fileName} (${file.size} bytes)`);
      const result = await parseImage(buffer, fileName);
      text = result.text;
      images = result.images;
    }

    const resultData = {
      text,
      images,
      metadata: {
        fileName: file.name,
        fileSize: file.size,
        fileType,
        parser: fileType === 'word' ? 'mammoth' : 'base64',
      },
    };

    return apiSuccess({ data: resultData });
  } catch (error) {
    log.error(`File parsing failed [file="${fileName ?? 'unknown'}"]:`, error);
    return apiError('PARSE_FAILED', 500, error instanceof Error ? error.message : 'Unknown error');
  }
}
