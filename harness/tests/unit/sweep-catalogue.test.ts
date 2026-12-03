import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileSchema } from '../../src/domain/ocsf/compile-schema.ts';
import type { CatalogueAction } from '../../src/domain/catalogue.ts';
import type { LookupRow } from '../../src/domain/lookup.ts';
import type { PackRunner } from '../../src/use-cases/ports.ts';
import { SweepCatalogue } from '../../src/use-cases/sweep-catalogue.ts';
import { tinyRawSchema } from '../support/raw-schema.ts';

const schemaSource = { load: async () => compileSchema(tinyRawSchema()) };

function action(name: string): CatalogueAction {
  return { action: name, category: name.split('.')[0] ?? name, catalogue: 'ghec', fields: [] };
}

function validOutput(classUid: number, index: number): Record<string, unknown> {
  return { __id: index, __packId: 'github-audit-ocsf', class_uid: classUid, category_uid: 3, activity_id: 3, type_uid: classUid * 100 + 3, time: 1, metadata: { version: '9.9.9' }, user: { name: 'x' } };
}

function runnerReturning(classUid: number): PackRunner {
  return { run: async (events) => ({ events: events.map((_, i) => validOutput(classUid, i)), errors: [] }) };
}

function sweep(actions: CatalogueAction[], rows: LookupRow[], runner: PackRunner): SweepCatalogue {
  return new SweepCatalogue({ load: async () => actions }, { load: async () => ({ rows, overrides: [] }) }, runner, schemaSource);
}

test('every action mapped to the class the lookup names, with valid output, is successful', async () => {
  const response = await sweep([action('team.add_member')], [{ key: 'team.*', classUid: 3006 }], runnerReturning(3006)).execute();

  assert.deepEqual(response, { successful: true, actionsChecked: 1, failures: [] });
});

test('an action whose category has no lookup row is reported', async () => {
  const response = await sweep([action('team.add_member')], [], runnerReturning(3006)).execute();

  assert.deepEqual(response.failures.map((f) => [f.action, f.errors]), [['team.add_member', ['CategoryNotInLookup']]]);
});

test('an output whose class differs from the lookup is reported', async () => {
  const response = await sweep([action('team.add_member')], [{ key: 'team.*', classUid: 3006 }], runnerReturning(3005)).execute();

  assert.deepEqual(response.failures[0]?.errors, ['ClassDiffersFromLookup', 'SchemaViolation']);
});

test('an action with no output event is reported', async () => {
  const empty: PackRunner = { run: async () => ({ events: [], errors: [] }) };

  const response = await sweep([action('team.add_member')], [{ key: 'team.*', classUid: 3006 }], empty).execute();

  assert.deepEqual(response.failures[0]?.errors, ['EventMissing']);
});

test('pack errors fail every action in the batch', async () => {
  const failing: PackRunner = { run: async (events) => ({ events: events.map((_, i) => validOutput(3006, i)), errors: ['{"level":"error"}'] }) };

  const response = await sweep([action('team.add_member')], [{ key: 'team.*', classUid: 3006 }], failing).execute();

  assert.deepEqual(response.failures[0]?.errors, ['PackReportedErrors']);
});

test('actions are sent in batches of at most 500', async () => {
  const sizes: number[] = [];
  const counting: PackRunner = { run: async (events) => { sizes.push(events.length); return { events: events.map((_, i) => validOutput(3006, i)), errors: [] }; } };
  const actions = Array.from({ length: 1001 }, (_, i) => action(`team.op_${i}`));

  const response = await sweep(actions, [{ key: 'team.*', classUid: 3006 }], counting).execute();

  assert.deepEqual(sizes, [500, 500, 1]);
  assert.equal(response.actionsChecked, 1001);
});
