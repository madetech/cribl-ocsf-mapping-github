import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileSchema } from '../../src/domain/ocsf/compile-schema.ts';
import { tinyRawSchema } from '../support/raw-schema.ts';

const schema = compileSchema(tinyRawSchema());
const groupManagement = schema.classes.get(3006);

test('class uid is category uid times 1000 plus class uid', () => {
  assert.equal(groupManagement?.caption, 'Group Management');
  assert.equal(groupManagement?.categoryUid, 3);
  assert.equal(groupManagement?.categoryName, 'Identity & Access Management');
});

test('class attributes merge along extends from base event through the category parent', () => {
  assert.deepEqual([...(groupManagement?.attributes.keys() ?? [])].sort(), ['activity_id', 'activity_name', 'category_name', 'category_uid', 'choice', 'class_name', 'class_uid', 'cloud_region', 'is_mfa', 'metadata', 'raw_data', 'src_endpoint', 'time', 'type_name', 'type_uid', 'unmapped', 'user', 'users']);
  assert.equal(groupManagement?.attributes.get('time')?.requirement, 'required');
  assert.equal(groupManagement?.attributes.get('users')?.requirement, 'optional');
});

test('attribute type details come from the dictionary', () => {
  assert.equal(groupManagement?.attributes.get('time')?.type, 'timestamp_t');
  assert.equal(groupManagement?.attributes.get('users')?.isArray, true);
  assert.equal(groupManagement?.attributes.get('user')?.objectType, 'user');
  assert.equal(groupManagement?.attributes.get('unmapped')?.objectType, 'object');
});

test('enums merge along extends and keep the sibling name', () => {
  assert.deepEqual(groupManagement?.attributes.get('activity_id')?.enumValues, { '0': 'Unknown', '3': 'Add User', '99': 'Other' });
  assert.equal(groupManagement?.attributes.get('activity_id')?.siblingOf, 'activity_name');
});

test('included profile attributes are tagged with the profile name', () => {
  assert.equal(groupManagement?.attributes.get('cloud_region')?.profile, 'cloud');
  assert.equal(groupManagement?.attributes.get('time')?.profile, undefined);
});

test('objects merge attributes and constraints along extends, with dictionary enums merged', () => {
  const user = schema.objects.get('user');
  assert.deepEqual([...(user?.attributes.keys() ?? [])].sort(), ['name', 'type', 'type_id', 'uid']);
  assert.deepEqual(user?.constraints, { atLeastOne: ['name', 'uid', 'type_id'] });
  assert.deepEqual(user?.attributes.get('type_id')?.enumValues, { '0': 'Unknown', '4': 'Service', '99': 'Other' });
  assert.equal(user?.attributes.get('name')?.type, 'username_t');
});

test('scalar types resolve through type inheritance to a base JSON type', () => {
  assert.equal(schema.scalarTypes.get('timestamp_t'), 'integer');
  assert.equal(schema.scalarTypes.get('username_t'), 'string');
  assert.equal(schema.scalarTypes.get('float_t'), 'number');
  assert.equal(schema.scalarTypes.get('boolean_t'), 'boolean');
  assert.equal(schema.scalarTypes.get('json_t'), 'json');
  assert.equal(schema.version, '9.9.9');
});

test('abstract parent classes are not addressable classes', () => {
  assert.deepEqual([...schema.classes.keys()], [3006]);
});

test('class_uid and category_uid enums hold the class and its category', () => {
  assert.deepEqual(groupManagement?.attributes.get('class_uid')?.enumValues, { '3006': 'Group Management' });
  assert.deepEqual(groupManagement?.attributes.get('category_uid')?.enumValues, { '3': 'Identity & Access Management' });
});

test('an attribute a category defines itself is not tied to the profile that also includes it', () => {
  assert.equal(groupManagement?.attributes.get('users')?.profile, undefined);
});

test('the observable type_id enum is built from observable numbers on types, attributes and objects', () => {
  assert.deepEqual(schema.objects.get('observable')?.attributes.get('type_id')?.enumValues, {
    '0': 'Unknown',
    '4': 'User Name',
    '16': 'HTTP User-Agent',
    '21': 'User',
    '99': 'Other',
  });
});
