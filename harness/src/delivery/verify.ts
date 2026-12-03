import { join } from 'node:path';
import { CachedCatalogueSource } from '../gateways/cached-catalogue-source.ts';
import { CachedSchemaSource } from '../gateways/cached-schema-source.ts';
import { CriblClient } from '../gateways/cribl-client.ts';
import { CriblPackRunner } from '../gateways/cribl-pack-runner.ts';
import { CsvMappingLookup } from '../gateways/csv-mapping-lookup.ts';
import { FileSystemExpectedOutputs } from '../gateways/file-system-expected-outputs.ts';
import { FileSystemSamples } from '../gateways/file-system-samples.ts';
import { CheckPackStructure } from '../use-cases/check-pack-structure.ts';
import { SweepCatalogue } from '../use-cases/sweep-catalogue.ts';
import { VerifySamples } from '../use-cases/verify-samples.ts';
import { buildPack } from './build-pack.ts';
import { cacheDir, harnessRoot, readInputsManifest, repositoryRoot } from './inputs.ts';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`set ${name}`);
  return value;
}

async function main(): Promise<void> {
  const manifest = readInputsManifest();
  const client = new CriblClient(required('CRIBL_URL'));
  await client.login(required('CRIBL_USERNAME'), required('CRIBL_PASSWORD'));
  console.log('WARNING: this installs the built pack into the Cribl at CRIBL_URL with force, which replaces an installed github-audit-ocsf pack.');
  const packId = await client.installPack(buildPack());
  const runner = new CriblPackRunner(client, packId);
  const schema = new CachedSchemaSource(join(cacheDir, manifest.ocsfSchema.dir));
  const lookup = new CsvMappingLookup(join(repositoryRoot, 'pack', 'data', 'lookups'));

  const structure = await new CheckPackStructure(runner, lookup).execute();
  console.log(`structure: ${structure.successful ? 'pass' : 'FAIL'}${structure.errors.map((e) => `\n  ${e.error} ${e.pipeline ?? ''}`).join('')}`);

  const samples = await new VerifySamples(
    new FileSystemSamples(join(repositoryRoot, 'pack', 'data', 'samples')),
    new FileSystemExpectedOutputs(join(harnessRoot, 'fixtures', 'expected')),
    runner,
    schema,
  ).execute();
  const failedSamples = samples.results.filter((r) => r.errors.length > 0);
  console.log(`samples: ${samples.results.length - failedSamples.length}/${samples.results.length} pass`);
  for (const r of failedSamples) console.log(`  ${r.sample}: ${r.errors.join(', ')} ${r.differences.join(' ')} ${r.violations.map((v) => `${v.code}@${v.path}`).join(' ')}`);

  const sweep = await new SweepCatalogue(new CachedCatalogueSource(cacheDir, manifest.catalogues), lookup, runner, schema).execute();
  console.log(`catalogue sweep: ${sweep.actionsChecked - sweep.failures.length}/${sweep.actionsChecked} actions pass`);
  for (const f of sweep.failures.slice(0, 50)) console.log(`  ${f.action}: ${f.errors.join(', ')} ${f.violations.map((v) => `${v.code}@${v.path}`).join(' ')}`);

  if (!structure.successful || !samples.successful || !sweep.successful) process.exit(1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
