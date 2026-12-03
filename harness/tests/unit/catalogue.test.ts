import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoriesOf, parseCatalogue } from '../../src/domain/catalogue.ts';

test('parseCatalogue reads action, category and fields', () => {
  const actions = parseCatalogue('ghec', [{ action: 'repo.create', description: 'x', fields: ['actor'] }]);

  assert.deepEqual(actions, [{ action: 'repo.create', category: 'repo', fields: ['actor'], catalogue: 'ghec' }]);
});

test('parseCatalogue keeps the category as the part before the first dot', () => {
  const actions = parseCatalogue('ghes-3.23', [{ action: 'business.members_can_update_protected_branches.clear', fields: [] }]);

  assert.equal(actions[0]?.category, 'business');
});

test('parseCatalogue rejects input that is not a list of actions', () => {
  assert.throws(() => parseCatalogue('ghec', { action: 'repo.create' }), /catalogue ghec is not a list/);
  assert.throws(() => parseCatalogue('ghec', [{ fields: [] }]), /catalogue ghec entry 0 has no action/);
});

test('categoriesOf returns sorted unique categories', () => {
  const actions = parseCatalogue('ghec', [
    { action: 'team.add_member', fields: [] },
    { action: 'repo.create', fields: [] },
    { action: 'repo.destroy', fields: [] },
  ]);

  assert.deepEqual(categoriesOf(actions), ['repo', 'team']);
});
