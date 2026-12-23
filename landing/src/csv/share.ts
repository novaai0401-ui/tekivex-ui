// ─────────────────────────────────────────────────────────────────────────────
// Share links carry the data itself, compressed, after the `#`. Browsers never
// send that part of an address to a server, so nothing is uploaded or stored.
// ─────────────────────────────────────────────────────────────────────────────
import { cleanConfig, type GridConfig } from './config';
import { CsvError, MAX_TEXT_LENGTH, parseCsv, type CsvTable } from './parse';

const PREFIX = '#grid=';
/** Longer links get cut by chat and mail apps, or refused by browsers. */
export const MAX_HASH_LENGTH = 30_000;

async function transform(bytes: Uint8Array<ArrayBuffer>, stream: GenericTransformStream, limit: number) {
  const reader = (new Blob([bytes]).stream().pipeThrough(stream) as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    // A short link can unpack to gigabytes: stop reading, don't just complain.
    if (size > limit) { await reader.cancel(); throw new Error('too large'); }
    chunks.push(new Uint8Array(value));
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

export async function encodeShare(text: string, config: GridConfig): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, text, config }));
  const packed = await transform(json, new CompressionStream('deflate-raw'), Infinity);
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  const hash = PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  if (hash.length > MAX_HASH_LENGTH) {
    throw new CsvError('This is too much data for a link. Share fewer rows, or copy the code and download the data instead.');
  }
  return hash;
}

export interface SharedGrid { text: string; table: CsvTable; config: GridConfig }

/** Null when the address holds no grid. */
export async function decodeShare(hash: string): Promise<SharedGrid | null> {
  if (!hash.startsWith(PREFIX)) return null;
  let text: unknown;
  let config: unknown;
  try {
    const binary = atob(hash.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = await transform(
      Uint8Array.from(binary, (c) => c.charCodeAt(0)),
      new DecompressionStream('deflate-raw'),
      MAX_TEXT_LENGTH,
    );
    ({ text, config } = JSON.parse(new TextDecoder().decode(bytes)));
    if (typeof text !== 'string') throw new Error('no text');
  } catch {
    throw new CsvError('This link is damaged or was cut short. Ask for it again, or paste the data below.');
  }
  const table = parseCsv(text);
  return { text, table, config: cleanConfig(config, table) };
}
