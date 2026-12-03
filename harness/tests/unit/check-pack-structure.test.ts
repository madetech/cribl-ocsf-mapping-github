import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLASS_PIPELINES, ENTRY_PIPELINE } from '../../src/domain/class-pipelines.ts';
import type { LookupRow } from '../../src/domain/lookup.ts';
import type { PackInspector, PipelineSummary, RouteSummary } from '../../src/use-cases/ports.ts';
import { CheckPackStructure } from '../../src/use-cases/check-pack-structure.ts';

const comment = { id: 'comment', final: false };

function goodPipelines(): PipelineSummary[] {
  const classIds = Object.values(CLASS_PIPELINES);
  const chains = [...classIds.filter((id) => id !== CLASS_PIPELINES[3004]), CLASS_PIPELINES[3004]].map((processor) => ({ id: 'chain', final: false, processor }));
  return [
    { id: ENTRY_PIPELINE, functions: [comment, { id: 'eval', final: true }, ...chains] },
    ...classIds.map((id) => ({ id, functions: [comment, { id: 'code', final: false }] })),
    { id: 'main', functions: [{ id: 'eval', final: false }] },
  ];
}

const goodRoutes: RouteSummary[] = [{ id: ENTRY_PIPELINE, pipeline: ENTRY_PIPELINE, final: true, filter: 'true' }];
const rows: LookupRow[] = [{ key: 'repo.*', classUid: 3004 }, { key: 'team.*', classUid: 3006 }];

function check(pipelines: PipelineSummary[], routes: RouteSummary[] = goodRoutes, lookupRows: LookupRow[] = rows) {
  const inspector: PackInspector = { pipelines: async () => pipelines, routes: async () => routes };
  return new CheckPackStructure(inspector, { load: async () => ({ rows: lookupRows, overrides: [] }) }).execute();
}

test('a pack with the expected structure is successful', async () => {
  assert.deepEqual(await check(goodPipelines()), { successful: true, errors: [] });
});

test('a pack with more than one route is reported', async () => {
  const response = await check(goodPipelines(), [...goodRoutes, { id: 'extra', pipeline: 'main', final: true, filter: 'true' }]);
  assert.deepEqual(response.errors, [{ error: 'NotExactlyOneRoute' }]);
});

test('a route that does not send events to the entry pipeline as final is reported', async () => {
  const response = await check(goodPipelines(), [{ id: 'r', pipeline: 'main', final: true, filter: 'true' }]);
  assert.deepEqual(response.errors, [{ error: 'RouteDoesNotTargetEntry' }]);
});

test('a pack pipeline that does not start with a comment is reported', async () => {
  const pipelines = goodPipelines().map((p) => (p.id === CLASS_PIPELINES[3006] ? { ...p, functions: p.functions.slice(1) } : p));
  assert.deepEqual((await check(pipelines)).errors, [{ error: 'PipelineWithoutLeadingComment', pipeline: CLASS_PIPELINES[3006] }]);
});

test('a final function in a class pipeline is reported', async () => {
  const pipelines = goodPipelines().map((p) => (p.id === CLASS_PIPELINES[3002] ? { ...p, functions: [...p.functions, { id: 'eval', final: true }] } : p));
  assert.deepEqual((await check(pipelines)).errors, [{ error: 'FinalInClassPipeline', pipeline: CLASS_PIPELINES[3002] }]);
});

test('a class pipeline no chain function reaches is reported', async () => {
  const pipelines = goodPipelines().map((p) => (p.id === ENTRY_PIPELINE ? { ...p, functions: p.functions.filter((f) => f.processor !== CLASS_PIPELINES[3008]) } : p));
  assert.deepEqual((await check(pipelines)).errors, [{ error: 'ClassPipelineNotChained', pipeline: CLASS_PIPELINES[3008] }]);
});

test('an Entity Management chain that is not the last chain is reported', async () => {
  const entityFirst = (functions: PipelineSummary['functions']) => {
    const entity = functions.filter((f) => f.processor === CLASS_PIPELINES[3004]);
    const rest = functions.filter((f) => f.processor !== CLASS_PIPELINES[3004]);
    return [rest[0]!, ...entity, ...rest.slice(1)];
  };
  const pipelines = goodPipelines().map((p) => (p.id === ENTRY_PIPELINE ? { ...p, functions: entityFirst(p.functions) } : p));
  assert.deepEqual((await check(pipelines)).errors, [{ error: 'EntityManagementNotLastChain' }]);
});

test('a lookup class with no class pipeline is reported', async () => {
  assert.deepEqual((await check(goodPipelines(), goodRoutes, [{ key: 'x.*', classUid: 6003 }])).errors, [{ error: 'LookupClassWithoutPipeline', pipeline: '6003' }]);
});

test('a class pipeline that is missing or has no functions is reported', async () => {
  const pipelines = goodPipelines().map((p) => (p.id === CLASS_PIPELINES[3007] ? { ...p, functions: [] } : p));
  assert.deepEqual((await check(pipelines)).errors, [
    { error: 'PipelineMissingOrEmpty', pipeline: CLASS_PIPELINES[3007] },
  ]);
});
