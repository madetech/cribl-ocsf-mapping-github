import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cacheDir, harnessRoot, readInputsManifest, repositoryRoot } from '../../src/delivery/inputs.ts';
import { CachedSchemaSource } from '../../src/gateways/cached-schema-source.ts';
import { FileSystemExpectedOutputs } from '../../src/gateways/file-system-expected-outputs.ts';
import { FileSystemSamples } from '../../src/gateways/file-system-samples.ts';
import { VerifySamples } from '../../src/use-cases/verify-samples.ts';
import { type InstalledPack, startCriblWithPack } from '../support/installed-pack.ts';

let pack: InstalledPack;

before(async () => {
  pack = await startCriblWithPack();
});

after(async () => {
  await pack?.cribl.stop();
});

test('every sample, run through the real pack in Cribl, matches its hand-written OCSF fixture and validates', async () => {
  const useCase = new VerifySamples(
    new FileSystemSamples(join(repositoryRoot, 'pack', 'data', 'samples')),
    new FileSystemExpectedOutputs(join(harnessRoot, 'fixtures', 'expected')),
    pack.runner,
    new CachedSchemaSource(join(cacheDir, readInputsManifest().ocsfSchema.dir)),
  );

  const response = await useCase.execute();
  writeFileSync(join(cacheDir, 'samples-report.json'), JSON.stringify(response, null, 2));

  const failures = response.results.filter((r) => r.errors.length > 0);
  assert.deepEqual(failures, [], JSON.stringify(failures, null, 2));
  assert.ok(response.results.length >= 9, `only ${response.results.length} samples ran`);
});
