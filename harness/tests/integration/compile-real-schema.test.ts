import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { compileSchema } from '../../src/domain/ocsf/compile-schema.ts';
import { loadRawSchemaFiles } from '../../src/gateways/cached-ocsf-schema-files.ts';
import { cacheDir, readInputsManifest } from '../../src/delivery/inputs.ts';

const schema = compileSchema(loadRawSchemaFiles(join(cacheDir, readInputsManifest().ocsfSchema.dir)));

test('the real schema compiles Group Management with group required', () => {
  const groupManagement = schema.classes.get(3006);
  assert.equal(groupManagement?.caption, 'Group Management');
  assert.equal(groupManagement?.attributes.get('group')?.requirement, 'required');
  assert.equal(groupManagement?.attributes.get('activity_id')?.enumValues?.['3'], 'Add User');
  assert.equal(groupManagement?.attributes.get('activity_id')?.enumValues?.['99'], 'Other');
});

test('the real schema requires src_endpoint for API Activity', () => {
  assert.equal(schema.classes.get(6003)?.attributes.get('src_endpoint')?.requirement, 'required');
});

test('the real endpoint object needs at least one identifying attribute', () => {
  assert.deepEqual(schema.objects.get('endpoint')?.constraints.atLeastOne, ['ip', 'mac', 'uid', 'name', 'hostname', 'instance_uid', 'interface_uid', 'interface_name']);
});

test('the real user type_id enum includes Service', () => {
  assert.equal(schema.objects.get('user')?.attributes.get('type_id')?.enumValues?.['4'], 'Service');
});

test('every class the pack uses exists in the real schema', () => {
  for (const uid of [3002, 3004, 3005, 3006, 3007, 3008]) assert.ok(schema.classes.has(uid), `class ${uid} missing`);
});
