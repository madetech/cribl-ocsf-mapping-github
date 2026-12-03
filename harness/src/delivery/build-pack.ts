import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repositoryRoot } from './inputs.ts';

export const packDir = join(repositoryRoot, 'pack');
export const distDir = join(repositoryRoot, 'dist');

export function buildPack(): string {
  const manifest = JSON.parse(readFileSync(join(packDir, 'package.json'), 'utf8')) as { name?: string; version?: string };
  if (!manifest.name || !manifest.version) throw new Error('pack/package.json needs a name and a version');
  mkdirSync(distDir, { recursive: true });
  const target = join(distDir, `${manifest.name}-${manifest.version}.crbl`);
  execFileSync('tar', ['--exclude', '.DS_Store', '-czf', target, '-C', packDir, '.'], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
  return target;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(buildPack());
}
