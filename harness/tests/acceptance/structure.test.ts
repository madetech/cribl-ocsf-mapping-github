import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { repositoryRoot } from '../../src/delivery/inputs.ts';
import { CsvMappingLookup } from '../../src/gateways/csv-mapping-lookup.ts';
import { CheckPackStructure } from '../../src/use-cases/check-pack-structure.ts';
import { type InstalledPack, startCriblWithPack } from '../support/installed-pack.ts';

let pack: InstalledPack;

before(async () => {
  pack = await startCriblWithPack();
});

after(async () => {
  await pack?.cribl.stop();
});

test('the installed pack has one route, a leading comment in every pipeline, every class chained, and no final in a class pipeline', async () => {
  const response = await new CheckPackStructure(pack.runner, new CsvMappingLookup(join(repositoryRoot, 'pack', 'data', 'lookups'))).execute();

  assert.deepEqual(response, { successful: true, errors: [] });
});
