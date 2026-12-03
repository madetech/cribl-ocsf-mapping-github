import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPack, packDir } from '../../src/delivery/build-pack.ts';
import { CriblClient } from '../../src/gateways/cribl-client.ts';
import { CriblPackRunner } from '../../src/gateways/cribl-pack-runner.ts';
import { type RunningCribl, startCribl } from '../support/cribl-container.ts';

let cribl: RunningCribl;
let client: CriblClient;
let runner: CriblPackRunner;

function functionCountInYaml(pipeline: string): number {
  const yaml = readFileSync(join(packDir, 'default', 'pipelines', pipeline, 'conf.yml'), 'utf8');
  return yaml.split('\n').filter((line) => /^ {2}- id: /.test(line)).length;
}

function buildBrokenPack(): string {
  const dir = mkdtempSync(join(tmpdir(), 'broken-pack-'));
  cpSync(packDir, join(dir, 'pack'), { recursive: true });
  const manifestPath = join(dir, 'pack', 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
  writeFileSync(manifestPath, JSON.stringify({ ...manifest, name: 'github-audit-ocsf-broken' }));
  const confPath = join(dir, 'pack', 'default', 'pipelines', 'github_audit_ocsf', 'conf.yml');
  writeFileSync(confPath, `${readFileSync(confPath, 'utf8')}\n  - id: eval\n    conf:\n      add:\n        - name: broken\n          value: a ? b : c\n`);
  const crbl = join(dir, 'github-audit-ocsf-broken.crbl');
  execFileSync('tar', ['-czf', crbl, '-C', join(dir, 'pack'), '.'], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
  return crbl;
}

before(async () => {
  cribl = await startCribl();
  client = new CriblClient(cribl.baseUrl);
  await client.login('admin', 'admin');
  assert.equal(await client.installPack(buildPack()), 'github-audit-ocsf');
  runner = new CriblPackRunner(client, 'github-audit-ocsf');
});

after(async () => {
  await cribl?.stop();
});

test('a non-GitHub event leaves the installed pack unchanged and flagged', async () => {
  const result = await runner.run([{ foo: 1 }]);

  assert.deepEqual(result.errors, []);
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0]?.['foo'], 1);
  assert.equal(result.events[0]?.['__ocsf_mapped'], false);
  assert.equal(result.events[0]?.['__packId'], 'github-audit-ocsf');
});

test('variables passed to run apply to that run and are restored afterwards', async () => {
  const dropped = await runner.run([{ foo: 1 }], { github_audit_ocsf_non_github_mode: "'drop'" });
  const afterwards = await runner.run([{ foo: 1 }]);

  assert.equal(dropped.events.length, 0);
  assert.equal(afterwards.events.length, 1);
  assert.equal((await client.variable('github-audit-ocsf', 'github_audit_ocsf_non_github_mode')).value, "'passthrough'");
});

test('the inspector lists every pack pipeline with the function count in its YAML', async () => {
  const pipelines = await runner.pipelines();
  const entry = pipelines.find((p) => p.id === 'github_audit_ocsf');

  assert.equal(entry?.functions.length, functionCountInYaml('github_audit_ocsf'));
  assert.equal(entry?.functions[0]?.id, 'comment');
  assert.deepEqual((await runner.routes()).map((r) => [r.id, r.pipeline, r.final]), [['github_audit_ocsf', 'github_audit_ocsf', true]]);
});

test('a pipeline YAML file Cribl cannot parse is reported as an error, not a silent pass-through', async () => {
  assert.equal(await client.installPack(buildBrokenPack()), 'github-audit-ocsf-broken');
  const broken = new CriblPackRunner(client, 'github-audit-ocsf-broken');

  const result = await broken.run([{ foo: 1 }]);

  assert.ok(result.errors.some((line) => line.includes('failed to parse config file')), `errors were: ${result.errors.join('\n')}`);
});
