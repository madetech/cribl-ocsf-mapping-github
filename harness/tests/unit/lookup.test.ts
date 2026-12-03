import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLookupCsv, resolve } from '../../src/domain/lookup.ts';

const header = 'key,class_uid,activity_id,severity_id,entity_type\n';

test('parseLookupCsv reads rows and leaves empty optional columns out', () => {
  assert.deepEqual(parseLookupCsv(`${header}repo.*,3004,,,\nteam.add_member,3006,3,2,Team\n`), [
    { key: 'repo.*', classUid: 3004 },
    { key: 'team.add_member', classUid: 3006, activityId: 3, severityId: 2, entityType: 'Team' },
  ]);
});

test('parseLookupCsv rejects a header that is not the pack header', () => {
  assert.throws(() => parseLookupCsv('action,class\nrepo.create,3004\n'), /unexpected lookup header/);
});

test('parseLookupCsv rejects a row whose class_uid is not a number', () => {
  assert.throws(() => parseLookupCsv(`${header}repo.*,entity,,,\n`), /row 1 has class_uid "entity"/);
});

const shipped = [
  { key: 'repo.*', classUid: 3004 },
  { key: 'repo.add_member', classUid: 3005, activityId: 1 },
];

test('resolve prefers an override for the exact action', () => {
  const overrides = [{ key: 'repo.add_member', classUid: 3006 }, { key: 'repo.*', classUid: 3007 }];
  assert.equal(resolve(shipped, overrides, 'repo.add_member')?.classUid, 3006);
});

test('resolve prefers an override category over the shipped exact action', () => {
  assert.equal(resolve(shipped, [{ key: 'repo.*', classUid: 3007 }], 'repo.add_member')?.classUid, 3007);
});

test('resolve uses the shipped exact action before the shipped category', () => {
  assert.equal(resolve(shipped, [], 'repo.add_member')?.classUid, 3005);
  assert.equal(resolve(shipped, [], 'repo.create')?.classUid, 3004);
});

test('resolve returns undefined when nothing matches', () => {
  assert.equal(resolve(shipped, [], 'newthing.create'), undefined);
});
