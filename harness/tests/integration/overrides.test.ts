import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packDir } from '../../src/delivery/build-pack.ts';
import { CriblClient } from '../../src/gateways/cribl-client.ts';
import { CriblPackRunner } from '../../src/gateways/cribl-pack-runner.ts';
import { type RunningCribl, startCribl } from '../support/cribl-container.ts';

const PACK_ID = 'github-audit-ocsf-overrides';
let cribl: RunningCribl;
let runner: CriblPackRunner;

const overrides = [
  'key,class_uid,activity_id,severity_id,entity_type',
  'repo.add_member,3004,3,4,',
  'team.*,3004,,2,',
  'org.*,3004,,3,',
  'org.add_member,3006,4,5,',
  'hook.*,3004,,,Webhook',
  'repo.*,3004,,,Repository',
  'copilot.*,3001,,,',
].join('\n');

function buildPackWithOverrides(): string {
  const dir = mkdtempSync(join(tmpdir(), 'overrides-pack-'));
  cpSync(packDir, join(dir, 'pack'), { recursive: true });
  const manifestPath = join(dir, 'pack', 'package.json');
  writeFileSync(manifestPath, JSON.stringify({ ...JSON.parse(readFileSync(manifestPath, 'utf8')), name: PACK_ID }));
  writeFileSync(join(dir, 'pack', 'data', 'lookups', 'github_audit_ocsf_actions_overrides.csv'), `${overrides}\n`);
  const crbl = join(dir, `${PACK_ID}.crbl`);
  execFileSync('tar', ['-czf', crbl, '-C', join(dir, 'pack'), '.'], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
  return crbl;
}

function event(action: string, fields: Record<string, unknown> = {}): Record<string, unknown> {
  return { '@timestamp': 1764724000000, _document_id: `doc-${action}`, action, actor: 'octo-admin', actor_id: 1001, operation_type: 'create', ...fields };
}

async function mapOne(input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const result = await runner.run([input]);
  assert.deepEqual(result.errors, []);
  assert.equal(result.events.length, 1);
  return result.events[0] ?? {};
}

before(async () => {
  cribl = await startCribl();
  const client = new CriblClient(cribl.baseUrl);
  await client.login('admin', 'admin');
  runner = new CriblPackRunner(client, await client.installPack(buildPackWithOverrides()));
});

after(async () => {
  await cribl?.stop();
});

test('an override for the exact action beats the shipped row for that action', async () => {
  const out = await mapOne(event('repo.add_member', { repo: 'example-org/example-repo', repo_id: 701, user: 'octo-member', user_id: 1002 }));
  assert.deepEqual([out['class_uid'], out['activity_id'], out['severity_id'], out['severity']], [3004, 3, 4, 'High']);
});

test('an override for the category beats the shipped row for the exact action', async () => {
  const out = await mapOne(event('team.add_member', { team: 'example-org/example-team', user: 'octo-member' }));
  assert.deepEqual([out['class_uid'], out['severity_id']], [3004, 2]);
});

test('an override for the exact action beats an override for its category', async () => {
  const out = await mapOne(event('org.add_member', { org: 'example-org', org_id: 601, user: 'octo-member', user_id: 1002 }));
  assert.deepEqual([out['class_uid'], out['activity_id'], out['severity_id']], [3006, 4, 5]);
});

test('entity_type sets entity.type, with name and uid from the name field and the category id', async () => {
  const out = await mapOne(event('hook.create', { name: 'web', hook_id: 901, repo: 'example-org/example-repo', repo_id: 701 }));
  assert.deepEqual(out['entity'], { name: 'web', uid: '901', type: 'Webhook', type_id: 99 });
});

test('entity_type with no name field takes the name from the most specific GitHub object', async () => {
  const out = await mapOne(event('repo.create', { repo: 'example-org/example-repo', repo_id: 701 }));
  assert.deepEqual(out['entity'], { name: 'example-org/example-repo', uid: '701', type: 'Repository', type_id: 99 });
});

test('an override class with no class pipeline falls back to Entity Management', async () => {
  const out = await mapOne(event('copilot.cfb_seat_assignment_created', { org: 'example-org', org_id: 601 }));
  assert.deepEqual([out['class_uid'], out['activity_id'], out['type_uid'], out['class_name']], [3004, 1, 300401, 'Entity Management']);
});
