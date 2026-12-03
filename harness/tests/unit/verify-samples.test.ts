import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileSchema } from '../../src/domain/ocsf/compile-schema.ts';
import type { ExpectedOutput, Sample } from '../../src/domain/expected-output.ts';
import type { PackRunResult, PackRunner } from '../../src/use-cases/ports.ts';
import { VerifySamples } from '../../src/use-cases/verify-samples.ts';
import { tinyRawSchema } from '../support/raw-schema.ts';

const schemaSource = { load: async () => compileSchema(tinyRawSchema()) };

function ocsfEvent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { class_uid: 3006, category_uid: 3, activity_id: 3, type_uid: 300603, time: 1, metadata: { version: '9.9.9' }, user: { name: 'octo-cat' }, ...overrides };
}

function packOutput(event: Record<string, unknown>): Record<string, unknown> {
  return { ...event, __packId: 'github-audit-ocsf', __ocsf_mapped: true, cribl_pipe: 'github_audit_ocsf', _time: 0.001 };
}

function fakeRunner(respond: (events: Record<string, unknown>[], variables?: Record<string, string>) => PackRunResult) {
  const calls: { events: Record<string, unknown>[]; variables: Record<string, string> | undefined }[] = [];
  const runner: PackRunner = {
    async run(events, variables) {
      calls.push({ events, variables });
      return respond(events, variables);
    },
  };
  return { runner, calls };
}

function useCase(samples: Sample[], expected: ExpectedOutput[], runner: PackRunner): VerifySamples {
  return new VerifySamples({ list: async () => samples }, { list: async () => expected }, runner, schemaSource);
}

test('a sample whose output matches its fixture and validates is successful', async () => {
  const { runner } = fakeRunner(() => ({ events: [packOutput(ocsfEvent())], errors: [] }));

  const response = await useCase([{ name: 'a', events: [{ action: 'x' }] }], [{ sample: 'a', expected: [ocsfEvent()] }], runner).execute();

  assert.deepEqual(response, { successful: true, results: [{ sample: 'a', errors: [], differences: [], violations: [] }] });
});

test('an output that differs from the fixture reports the differing path', async () => {
  const { runner } = fakeRunner(() => ({ events: [packOutput(ocsfEvent({ time: 2 }))], errors: [] }));

  const response = await useCase([{ name: 'a', events: [{}] }], [{ sample: 'a', expected: [ocsfEvent()] }], runner).execute();

  assert.equal(response.successful, false);
  assert.deepEqual(response.results[0]?.errors, ['OutputDiffersFromFixture']);
  assert.deepEqual(response.results[0]?.differences, ['time']);
});

test('an output that fails schema validation reports the violations', async () => {
  const invalid = ocsfEvent({ foo: 1 });
  const { runner } = fakeRunner(() => ({ events: [packOutput(invalid)], errors: [] }));

  const response = await useCase([{ name: 'a', events: [{}] }], [{ sample: 'a', expected: [invalid] }], runner).execute();

  assert.deepEqual(response.results[0]?.errors, ['SchemaViolation']);
  assert.deepEqual(response.results[0]?.violations.map((v) => v.path), ['foo']);
});

test('a sample with no fixture and a fixture with no sample are both reported', async () => {
  const { runner } = fakeRunner(() => ({ events: [], errors: [] }));

  const response = await useCase([{ name: 'a', events: [{}] }], [{ sample: 'b', expected: [] }], runner).execute();

  assert.deepEqual(response.results, [
    { sample: 'a', errors: ['SampleHasNoFixture'], differences: [], violations: [] },
    { sample: 'b', errors: ['FixtureHasNoSample'], differences: [], violations: [] },
  ]);
});

test('errors reported by the pack fail every sample in that run', async () => {
  const { runner } = fakeRunner(() => ({ events: [packOutput(ocsfEvent())], errors: ['{"level":"error"}'] }));

  const response = await useCase([{ name: 'a', events: [{}] }], [{ sample: 'a', expected: [ocsfEvent()] }], runner).execute();

  assert.deepEqual(response.results[0]?.errors, ['PackReportedErrors']);
});

test('an output the pack did not process is reported', async () => {
  const { runner } = fakeRunner(() => ({ events: [ocsfEvent()], errors: [] }));

  const response = await useCase([{ name: 'a', events: [{}] }], [{ sample: 'a', expected: [ocsfEvent()] }], runner).execute();

  assert.deepEqual(response.results[0]?.errors, ['PackDidNotRun']);
});

test('a different number of output events than expected is reported', async () => {
  const { runner } = fakeRunner(() => ({ events: [], errors: [] }));

  const response = await useCase([{ name: 'a', events: [{}] }], [{ sample: 'a', expected: [ocsfEvent()] }], runner).execute();

  assert.deepEqual(response.results[0]?.errors, ['EventCountMismatch']);
});

test('a pass-through output is compared but not schema validated', async () => {
  const passThrough = { foo: 1, __packId: 'github-audit-ocsf', __ocsf_mapped: false };
  const { runner } = fakeRunner(() => ({ events: [passThrough], errors: [] }));

  const response = await useCase([{ name: 'a', events: [{ foo: 1 }] }], [{ sample: 'a', expected: [{ foo: 1 }] }], runner).execute();

  assert.deepEqual(response.results[0]?.errors, []);
});

test('samples are grouped into one run per distinct variables setting', async () => {
  const { runner, calls } = fakeRunner((events) => ({ events: events.map(() => packOutput(ocsfEvent())), errors: [] }));
  const drop = { github_audit_ocsf_non_github_mode: "'drop'" };

  await useCase(
    [{ name: 'a', events: [{ n: 1 }] }, { name: 'b', events: [{ n: 2 }] }, { name: 'c', events: [{ n: 3 }] }],
    [{ sample: 'a', expected: [ocsfEvent()] }, { sample: 'b', variables: drop, expected: [ocsfEvent()] }, { sample: 'c', expected: [ocsfEvent()] }],
    runner,
  ).execute();

  assert.deepEqual(calls.map((c) => [c.events.length, c.variables]), [[2, {}], [1, drop]]);
});
