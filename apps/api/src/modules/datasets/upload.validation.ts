import Papa from 'papaparse';
import imageSize from 'image-size';
import path from 'node:path';

export const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
export const TEXT_EXTENSIONS = ['.txt', '.csv', '.json', '.jsonl'] as const;
export const MAX_TEXT_RECORD_CHARS = 100_000;
export const MAX_RECORDS_PER_FILE = 10_000;

export class FileRejected extends Error {}

const startsWith = (buf: Buffer, bytes: number[], offset = 0) => bytes.every((b, i) => buf[offset + i] === b);

export const sniffImageMime = (buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null => {
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
};

const EXT_MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

export const safeFileName = (name: string): string =>
  path
    .basename(name)
    .replace(/[^\w.\- ]+/g, '_')
    .slice(0, 180) || 'file';

export interface ValidatedImage {
  mimeType: string;
  width: number;
  height: number;
}

export const validateImage = (fileName: string, buf: Buffer): ValidatedImage => {
  const ext = path.extname(fileName).toLowerCase();
  if (!(IMAGE_EXTENSIONS as readonly string[]).includes(ext)) throw new FileRejected(`Unsupported image extension ${ext || '(none)'}`);
  const mime = sniffImageMime(buf);
  if (!mime) throw new FileRejected('File content is not a valid JPG, PNG or WEBP image');
  if (EXT_MIME[ext] !== mime) throw new FileRejected(`Extension ${ext} does not match the file content (${mime})`);
  let dims: { width?: number; height?: number };
  try {
    dims = imageSize(buf);
  } catch {
    throw new FileRejected('Could not read image dimensions');
  }
  if (!dims.width || !dims.height) throw new FileRejected('Could not read image dimensions');
  return { mimeType: mime, width: dims.width, height: dims.height };
};

const TEXT_MIME: Record<string, string> = {
  '.txt': 'text/plain',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.jsonl': 'application/x-ndjson',
};

const decodeUtf8 = (buf: Buffer): string => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, '');
  } catch {
    throw new FileRejected('File is not valid UTF-8 text');
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const textFromRecord = (value: unknown, where: string): string => {
  if (typeof value === 'string') return value;
  if (isRecord(value)) {
    if (typeof value.text === 'string') return value.text;

    const turns = value.messages ?? value.conversation ?? value.turns;
    if (turns !== undefined) {
      if (!Array.isArray(turns)) throw new FileRejected(`${where}: conversation messages must be an array`);
      const lines = turns.map((turn, i) => {
        if (typeof turn === 'string') return turn.trim();
        if (!isRecord(turn)) throw new FileRejected(`${where}, message ${i + 1}: expected text or a message object`);
        const content = turn.content ?? turn.text ?? turn.value ?? turn.message;
        if (typeof content !== 'string') throw new FileRejected(`${where}, message ${i + 1}: expected a string in "content"`);
        const speaker = [turn.role, turn.speaker, turn.from, turn.name].find((part): part is string => typeof part === 'string' && part.trim().length > 0);
        return speaker ? `${speaker.trim()}: ${content}` : content;
      });
      return lines.filter((line) => line.trim().length > 0).join('\n');
    }
  }
  throw new FileRejected(`${where}: expected text, or a conversation with a "messages" array`);
};

export interface TextRecord {
  name: string;
  text: string;
}

/** Splits text uploads into examples. Structured conversations stay together as one example. */
export const parseTextFile = (fileName: string, buf: Buffer): { mimeType: string; records: TextRecord[] } => {
  const ext = path.extname(fileName).toLowerCase();
  if (!(TEXT_EXTENSIONS as readonly string[]).includes(ext)) throw new FileRejected(`Unsupported text extension ${ext || '(none)'}`);
  if (buf.includes(0)) throw new FileRejected('Binary content is not allowed in text files');
  const content = decodeUtf8(buf);
  const base = path.basename(fileName, ext);
  let texts: string[] = [];

  if (ext === '.txt') {
    texts = [content];
  } else if (ext === '.json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new FileRejected('Invalid JSON');
    }
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    texts = arr.map((v, i) => textFromRecord(v, `Record ${i + 1}`));
  } else if (ext === '.jsonl') {
    texts = content
      .split(/\r?\n/)
      .map((l, i) => ({ l: l.trim(), i }))
      .filter(({ l }) => l.length > 0)
      .map(({ l, i }) => {
        try {
          return textFromRecord(JSON.parse(l), `Line ${i + 1}`);
        } catch (e) {
          if (e instanceof FileRejected) throw e;
          throw new FileRejected(`Line ${i + 1}: invalid JSON`);
        }
      });
  } else {
    const result = Papa.parse<Record<string, string>>(content, { header: true, skipEmptyLines: true });
    if (result.errors.length > 0) throw new FileRejected(`CSV error: ${result.errors[0]?.message ?? 'parse failed'}`);
    const fields = result.meta.fields ?? [];
    const column = fields.find((f) => f.trim().toLowerCase() === 'text') ?? fields[0];
    if (!column) throw new FileRejected('CSV has no columns');
    texts = result.data.map((row) => row[column] ?? '');
  }

  texts = texts.filter((t) => t.trim().length > 0);
  if (texts.length === 0) throw new FileRejected('File contains no text records');
  if (texts.length > MAX_RECORDS_PER_FILE) throw new FileRejected(`Too many records (max ${MAX_RECORDS_PER_FILE})`);
  const tooLong = texts.findIndex((t) => t.length > MAX_TEXT_RECORD_CHARS);
  if (tooLong >= 0) throw new FileRejected(`Record ${tooLong + 1} exceeds ${MAX_TEXT_RECORD_CHARS} characters`);

  const pad = String(texts.length).length;
  return {
    mimeType: TEXT_MIME[ext] ?? 'text/plain',
    records: texts.map((text, i) => ({
      name: texts.length === 1 ? `${base}${ext}` : `${base}-${String(i + 1).padStart(pad, '0')}${ext}`,
      text,
    })),
  };
};
