import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { createPackArchive, type ArchiveFile } from '../../src/delivery/pack-archive.ts';

interface TarEntry {
  name: string;
  mode: string;
  uid: string;
  gid: string;
  size: number;
  mtime: string;
  type: string;
  magic: string;
  uname: string;
  gname: string;
  content: string;
}

function text(block: Uint8Array, offset: number, length: number): string {
  return new TextDecoder().decode(block.subarray(offset, offset + length)).replace(/\0.*$/s, '');
}

function checksumMatches(header: Uint8Array): boolean {
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : header[i] ?? 0;
  return parseInt(text(header, 148, 8).trim(), 8) === sum;
}

function readTar(archive: Uint8Array): TarEntry[] {
  const tar = gunzipSync(archive);
  assert.equal(tar.length % 512, 0, 'tar length is a multiple of 512');
  const entries: TarEntry[] = [];
  let offset = 0;
  while (offset < tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    assert.ok(checksumMatches(header), `header checksum at offset ${offset}`);
    const size = parseInt(text(header, 124, 12).trim(), 8);
    entries.push({
      name: text(header, 0, 100),
      mode: text(header, 100, 8),
      uid: text(header, 108, 8),
      gid: text(header, 116, 8),
      size,
      mtime: text(header, 136, 12),
      type: text(header, 156, 1),
      magic: text(header, 257, 6),
      uname: text(header, 265, 32),
      gname: text(header, 297, 32),
      content: new TextDecoder().decode(tar.subarray(offset + 512, offset + 512 + size)),
    });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  assert.ok(tar.subarray(offset).length >= 1024, 'archive ends with two zero blocks');
  return entries;
}

const file = (path: string, content: string): ArchiveFile => ({ path, content: new TextEncoder().encode(content) });

test('createPackArchive writes parent directories before their files, sorted, with a ./ prefix', () => {
  const entries = readTar(createPackArchive([file('default/vars.yml', 'v'), file('package.json', '{}'), file('data/lookups/a.csv', 'k')]));

  assert.deepEqual(entries.map((entry) => [entry.name, entry.type]), [
    ['./', '5'],
    ['./data/', '5'],
    ['./data/lookups/', '5'],
    ['./data/lookups/a.csv', '0'],
    ['./default/', '5'],
    ['./default/vars.yml', '0'],
    ['./package.json', '0'],
  ]);
});

test('createPackArchive writes file contents and sizes', () => {
  const entries = readTar(createPackArchive([file('README.md', 'hello\n'), file('LICENSE', 'x'.repeat(600))]));

  assert.deepEqual(entries.filter((entry) => entry.type === '0').map((entry) => [entry.name, entry.size, entry.content]), [
    ['./LICENSE', 600, 'x'.repeat(600)],
    ['./README.md', 6, 'hello\n'],
  ]);
});

test('createPackArchive writes no builder identity, no file time and fixed modes', () => {
  const entries = readTar(createPackArchive([file('default/vars.yml', 'v')]));

  assert.deepEqual(
    entries.map((entry) => [entry.name, entry.mode, entry.uid, entry.gid, entry.mtime, entry.uname, entry.gname, entry.magic]),
    [
      ['./', '0000755', '0000000', '0000000', '00000000000', '', '', 'ustar'],
      ['./default/', '0000755', '0000000', '0000000', '00000000000', '', '', 'ustar'],
      ['./default/vars.yml', '0000644', '0000000', '0000000', '00000000000', '', '', 'ustar'],
    ],
  );
});

test('createPackArchive gives the same bytes for the same files in any order', () => {
  const first = createPackArchive([file('a.txt', '1'), file('b/c.txt', '2')]);
  const second = createPackArchive([file('b/c.txt', '2'), file('a.txt', '1')]);

  assert.deepEqual(second, first);
});

test('createPackArchive writes a gzip header with no time and the Unix OS code', () => {
  const archive = createPackArchive([file('a.txt', '1')]);

  assert.deepEqual([...archive.subarray(0, 10)], [0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 2, 3]);
});

test('createPackArchive refuses a path that does not fit the tar name field', () => {
  assert.throws(() => createPackArchive([file(`${'d/'.repeat(49)}ab`, '1')]), /path is longer than 100 bytes: \.\/(d\/){49}ab/);
});

test('createPackArchive refuses an absolute path or a path that leaves the pack', () => {
  assert.throws(() => createPackArchive([file('/etc/passwd', '1')]), /path is not inside the pack: \/etc\/passwd/);
  assert.throws(() => createPackArchive([file('a/../../b', '1')]), /path is not inside the pack: a\/\.\.\/\.\.\/b/);
});
