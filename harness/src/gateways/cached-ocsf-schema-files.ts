import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { RawSchemaFiles } from '../domain/ocsf/schema.ts';

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function jsonFilesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return jsonFilesUnder(path);
    return path.endsWith('.json') ? [path] : [];
  });
}

function keyedByRelativeName(dir: string): Record<string, unknown> {
  return Object.fromEntries(jsonFilesUnder(dir).map((file) => [relative(dir, file).replace(/\.json$/, ''), readJson(file)]));
}

export function loadRawSchemaFiles(dir: string): RawSchemaFiles {
  const version = (readJson(join(dir, 'version.json')) as { version: string }).version;
  return {
    version,
    dictionary: readJson(join(dir, 'dictionary.json')),
    categories: readJson(join(dir, 'categories.json')),
    events: keyedByRelativeName(join(dir, 'events')),
    objects: keyedByRelativeName(join(dir, 'objects')),
    profiles: keyedByRelativeName(join(dir, 'profiles')),
  };
}
