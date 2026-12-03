import { posix } from 'node:path';
import { gzipSync } from 'node:zlib';

export interface ArchiveFile {
  path: string;
  content: Uint8Array;
}

interface Entry {
  name: string;
  content?: Uint8Array;
}

const BLOCK = 512;
const UNIX_OS_CODE = 3;

// Writes a gzip-compressed ustar archive in the layout `tar -czf <file> -C pack .` gives,
// without the parts that change from build to build or name the builder: every time is 0,
// owner and group are 0 with no names, modes are fixed, and entries are sorted by name.
export function createPackArchive(files: ArchiveFile[]): Uint8Array {
  const entries = new Map<string, Entry>([['./', { name: './' }]]);
  for (const file of files) {
    const path = insidePack(file.path);
    const parts = path.split('/');
    for (let depth = 1; depth < parts.length; depth++) {
      const directory = `./${parts.slice(0, depth).join('/')}/`;
      entries.set(directory, { name: directory });
    }
    entries.set(`./${path}`, { name: `./${path}`, content: file.content });
  }
  const sorted = [...entries.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const blocks: Uint8Array[] = [];
  for (const entry of sorted) {
    blocks.push(header(entry));
    if (entry.content) {
      blocks.push(entry.content);
      const padding = (BLOCK - (entry.content.length % BLOCK)) % BLOCK;
      blocks.push(new Uint8Array(padding));
    }
  }
  blocks.push(new Uint8Array(BLOCK * 2));
  const gzip = gzipSync(Buffer.concat(blocks), { level: 9 });
  gzip[9] = UNIX_OS_CODE;
  return new Uint8Array(gzip);
}

function insidePack(path: string): string {
  const normalised = posix.normalize(path);
  if (posix.isAbsolute(normalised) || normalised === '..' || normalised.startsWith('../') || normalised === '.') {
    throw new Error(`path is not inside the pack: ${path}`);
  }
  return normalised;
}

function header(entry: Entry): Uint8Array {
  const name = new TextEncoder().encode(entry.name);
  if (name.length > 100) throw new Error(`path is longer than 100 bytes: ${entry.name}`);
  const block = new Uint8Array(BLOCK);
  const isFile = entry.content !== undefined;
  block.set(name, 0);
  writeOctal(block, 100, 8, isFile ? 0o644 : 0o755);
  writeOctal(block, 108, 8, 0);
  writeOctal(block, 116, 8, 0);
  writeOctal(block, 124, 12, entry.content?.length ?? 0);
  writeOctal(block, 136, 12, 0);
  block.fill(32, 148, 156);
  block[156] = (isFile ? '0' : '5').charCodeAt(0);
  block.set(new TextEncoder().encode('ustar\u000000'), 257);
  const checksum = block.reduce((sum, byte) => sum + byte, 0);
  block.set(new TextEncoder().encode(`${checksum.toString(8).padStart(6, '0')}\u0000 `), 148);
  return block;
}

function writeOctal(block: Uint8Array, offset: number, length: number, value: number): void {
  block.set(new TextEncoder().encode(`${value.toString(8).padStart(length - 1, '0')}\u0000`), offset);
}
