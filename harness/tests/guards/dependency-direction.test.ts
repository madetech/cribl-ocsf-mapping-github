import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const harnessRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = join(harnessRoot, 'src');
const innerLayers = ['domain', 'use-cases'].map((layer) => join(src, layer));
const outerLayers = ['gateways', 'delivery'].map((layer) => join(src, layer));
const ambientCalls = ['Date.now(', 'new Date(', 'Math.random(', 'process.env'];

function tsFilesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsFilesUnder(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

function importSpecifiers(source: string): string[] {
  const pattern = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  return [...source.matchAll(pattern)].map((match) => match[1] ?? match[2] ?? '');
}

test('the inner layers exist', () => {
  for (const layer of innerLayers) assert.ok(statSync(layer).isDirectory(), `${layer} is missing`);
});

test('domain and use-cases never import gateways or delivery', () => {
  const offences = innerLayers.flatMap(tsFilesUnder).flatMap((file) =>
    importSpecifiers(readFileSync(file, 'utf8'))
      .filter((spec) => spec.startsWith('.'))
      .map((spec) => resolve(dirname(file), spec))
      .filter((target) => outerLayers.some((outer) => target.startsWith(outer)))
      .map((target) => `${relative(harnessRoot, file)} imports ${relative(harnessRoot, target)}`),
  );
  assert.deepEqual(offences, []);
});

test('domain and use-cases never read the clock, randomness or the environment', () => {
  const offences = innerLayers.flatMap(tsFilesUnder).flatMap((file) => {
    const source = readFileSync(file, 'utf8');
    return ambientCalls.filter((call) => source.includes(call)).map((call) => `${relative(harnessRoot, file)} uses ${call}`);
  });
  assert.deepEqual(offences, []);
});
