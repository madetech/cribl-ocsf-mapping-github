import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createPackArchive } from './pack-archive.ts';
import { repositoryRoot } from './inputs.ts';

export const packDir = join(repositoryRoot, 'pack');
export const distDir = join(repositoryRoot, 'dist');

export function buildPack(): string {
  const manifest = JSON.parse(readFileSync(join(packDir, 'package.json'), 'utf8')) as { name?: string; version?: string };
  if (!manifest.name || !manifest.version) throw new Error('pack/package.json needs a name and a version');
  const files = readdirSync(packDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      return { path: relative(packDir, path).split(sep).join('/'), content: new Uint8Array(readFileSync(path)) };
    });
  mkdirSync(distDir, { recursive: true });
  const target = join(distDir, `${manifest.name}-${manifest.version}.crbl`);
  writeFileSync(target, createPackArchive(files));
  return target;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(buildPack());
}
