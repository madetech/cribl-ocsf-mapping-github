import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cacheDir, readInputsManifest, repositoryRoot } from '../../src/delivery/inputs.ts';
import { CachedCatalogueSource } from '../../src/gateways/cached-catalogue-source.ts';
import { CachedSchemaSource } from '../../src/gateways/cached-schema-source.ts';
import { CsvMappingLookup } from '../../src/gateways/csv-mapping-lookup.ts';
import { SweepCatalogue } from '../../src/use-cases/sweep-catalogue.ts';
import { type InstalledPack, startCriblWithPack } from '../support/installed-pack.ts';

const manifest = readInputsManifest();
let pack: InstalledPack;

before(async () => {
  pack = await startCriblWithPack();
});

after(async () => {
  await pack?.cribl.stop();
});

test('every action in the GHEC and GHES 3.23 catalogues maps to its lookup class and validates as OCSF 1.10.0', async () => {
  const useCase = new SweepCatalogue(
    new CachedCatalogueSource(cacheDir, manifest.catalogues),
    new CsvMappingLookup(join(repositoryRoot, 'pack', 'data', 'lookups')),
    pack.runner,
    new CachedSchemaSource(join(cacheDir, manifest.ocsfSchema.dir)),
  );

  const response = await useCase.execute();
  writeFileSync(join(cacheDir, 'sweep-report.json'), JSON.stringify(response, null, 2));

  assert.equal(response.actionsChecked, 1163);
  assert.deepEqual(response.failures.slice(0, 20), [], `${response.failures.length} actions failed; see .cache/sweep-report.json`);
});
