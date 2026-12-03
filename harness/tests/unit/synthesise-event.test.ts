import { test } from 'node:test';
import assert from 'node:assert/strict';
import { synthesiseEvent } from '../../src/domain/synthesise-event.ts';

test('synthesiseEvent fills every catalogue field with a deterministic placeholder', () => {
  const event = synthesiseEvent({ action: 'team.add_member', category: 'team', catalogue: 'ghec', fields: ['@timestamp', 'actor', 'actor_id', 'actor_is_bot', 'team', 'created_at'] }, 7);

  assert.deepEqual(event, {
    '@timestamp': 1764720000007,
    actor: 'example-actor',
    actor_id: 1007,
    actor_is_bot: false,
    team: 'example-team',
    created_at: 1764720000007,
    action: 'team.add_member',
    operation_type: 'create',
  });
});

test('synthesiseEvent derives operation_type from the operation name', () => {
  const op = (action: string) => synthesiseEvent({ action, category: 'x', catalogue: 'ghec', fields: [] }, 0)['operation_type'];
  assert.equal(op('repo.create'), 'create');
  assert.equal(op('team.add_repository'), 'create');
  assert.equal(op('repo.destroy'), 'remove');
  assert.equal(op('hook.delete'), 'remove');
  assert.equal(op('org.remove_member'), 'remove');
  assert.equal(op('repo.access'), 'access');
  assert.equal(op('repo.transfer'), 'transfer');
  assert.equal(op('repo.rename'), 'modify');
});

test('synthesiseEvent always sets the fields the pack needs to detect a GitHub event', () => {
  const event = synthesiseEvent({ action: 'audit_log_streaming.create', category: 'audit_log_streaming', catalogue: 'ghes-3.23', fields: [] }, 3);

  assert.equal(event['@timestamp'], 1764720000003);
  assert.equal(event['actor'], 'example-actor');
  assert.equal(event['action'], 'audit_log_streaming.create');
});
