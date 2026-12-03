import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface InputsManifest {
  criblImage: string;
  criblImageTag: string;
  ocsfSchema: { version: string; url: string; sha256: string; dir: string };
  catalogues: { id: string; url: string; sha256: string; file: string }[];
}

export const harnessRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const repositoryRoot = resolve(harnessRoot, '..');
export const cacheDir = join(harnessRoot, '.cache');

export function readInputsManifest(): InputsManifest {
  return JSON.parse(readFileSync(join(harnessRoot, 'inputs.json'), 'utf8')) as InputsManifest;
}
