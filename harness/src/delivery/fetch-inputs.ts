import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cacheDir, readInputsManifest } from './inputs.ts';

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function download(url: string, expectedSha: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed for ${url}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const actual = sha256(bytes);
  if (actual !== expectedSha) throw new Error(`checksum mismatch for ${url}: expected ${expectedSha}, got ${actual}`);
  return bytes;
}

async function main(): Promise<void> {
  const manifest = readInputsManifest();
  mkdirSync(cacheDir, { recursive: true });

  for (const catalogue of manifest.catalogues) {
    const target = join(cacheDir, catalogue.file);
    if (existsSync(target) && sha256(readFileSync(target)) === catalogue.sha256) {
      console.log(`cached: ${catalogue.file}`);
      continue;
    }
    writeFileSync(target, await download(catalogue.url, catalogue.sha256));
    console.log(`fetched: ${catalogue.file}`);
  }

  const schema = manifest.ocsfSchema;
  const schemaDir = join(cacheDir, schema.dir);
  const marker = join(schemaDir, '.sha256');
  if (existsSync(marker) && readFileSync(marker, 'utf8') === schema.sha256) {
    console.log(`cached: ${schema.dir}`);
    return;
  }
  const archive = join(cacheDir, `${schema.dir}.tar.gz`);
  writeFileSync(archive, await download(schema.url, schema.sha256));
  rmSync(schemaDir, { recursive: true, force: true });
  mkdirSync(schemaDir, { recursive: true });
  execFileSync('tar', ['-xzf', archive, '-C', schemaDir, '--strip-components=1']);
  writeFileSync(marker, schema.sha256);
  rmSync(archive);
  console.log(`fetched: ${schema.dir}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
