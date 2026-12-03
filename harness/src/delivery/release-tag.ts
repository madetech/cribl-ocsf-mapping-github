import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { packDir } from './build-pack.ts';

export function releaseVersion(tag: string, packVersion: string): string {
  const match = /^v(\d+\.\d+\.\d+)$/.exec(tag);
  if (!match) throw new Error(`tag ${tag} is not v<major>.<minor>.<patch>`);
  if (match[1] !== packVersion) throw new Error(`tag ${tag} does not match pack/package.json version ${packVersion}`);
  return packVersion;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const manifest = JSON.parse(readFileSync(join(packDir, 'package.json'), 'utf8')) as { version?: string };
  console.log(releaseVersion(process.argv[2] ?? '', manifest.version ?? ''));
}
