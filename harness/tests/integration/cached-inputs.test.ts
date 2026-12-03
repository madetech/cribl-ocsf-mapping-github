import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { categoriesOf } from '../../src/domain/catalogue.ts';
import { loadCatalogues } from '../../src/gateways/cached-action-catalogue.ts';
import { loadRawSchemaFiles } from '../../src/gateways/cached-ocsf-schema-files.ts';
import { cacheDir, readInputsManifest } from '../../src/delivery/inputs.ts';

const manifest = readInputsManifest();

test('the GHEC catalogue at the pinned commit has 1007 actions in 163 categories', () => {
  const ghec = loadCatalogues(cacheDir, manifest.catalogues.filter((c) => c.id === 'ghec'));

  assert.equal(ghec.length, 1007);
  assert.equal(categoriesOf(ghec).length, 163);
});

test('the GHES 3.23 catalogue at the pinned commit has 901 actions in 140 categories', () => {
  const ghes = loadCatalogues(cacheDir, manifest.catalogues.filter((c) => c.id === 'ghes-3.23'));

  assert.equal(ghes.length, 901);
  assert.equal(categoriesOf(ghes).length, 140);
});

test('the cached OCSF schema is version 1.10.0 and has the group management class file', () => {
  const files = loadRawSchemaFiles(join(cacheDir, manifest.ocsfSchema.dir));

  assert.equal(files.version, '1.10.0');
  assert.ok(files.events['iam/group_management']);
  assert.ok(files.objects['endpoint']);
  assert.ok(files.profiles['cloud']);
});
