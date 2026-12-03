import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { buildPack, packDir } from '../../src/delivery/build-pack.ts';

// The oracle is the system tar program, not the archive writer: these tests read the
// built pack the way an installer reads it.

function packFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)))
    .sort();
}

function extract(archive: string): string {
  const directory = mkdtempSync(join(tmpdir(), 'built-pack-'));
  execFileSync('tar', ['-xzf', archive, '-C', directory]);
  return directory;
}

const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

test('system tar extracts every pack file, unchanged, and no other file', () => {
  const directory = extract(buildPack());
  try {
    assert.deepEqual(packFiles(directory), packFiles(packDir));
    for (const path of packFiles(packDir)) {
      assert.deepEqual(readFileSync(join(directory, path)), readFileSync(join(packDir, path)), path);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('every built pack file has time 0 and mode 0644', () => {
  const directory = extract(buildPack());
  try {
    const found = packFiles(directory).map((path) => {
      const stat = statSync(join(directory, path));
      return [path, stat.mtimeMs, (stat.mode & 0o777).toString(8)];
    });
    assert.deepEqual(found, packFiles(packDir).map((path) => [path, 0, '644']));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('every built pack entry has owner 0 and group 0', () => {
  const listing = execFileSync('tar', ['-tvzf', buildPack(), '--numeric-owner'], { encoding: 'utf8' }).trim().split('\n');
  // bsdtar prints "<mode> <links> <uid> <gid> ..."; GNU tar prints "<mode> <uid>/<gid> ...".
  const notRoot = listing.filter((line) => !/^[-d]\S+\s+(?:\d+\s+0\s+0|0\/0)\s/.test(line));

  assert.ok(listing.length > packFiles(packDir).length, 'listing has the files and their directories');
  assert.deepEqual(notRoot, []);
});

test('two builds of the same pack have the same SHA-256', () => {
  const first = sha256(buildPack());
  const second = sha256(buildPack());

  assert.equal(second, first);
});
