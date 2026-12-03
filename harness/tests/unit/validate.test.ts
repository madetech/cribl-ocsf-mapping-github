import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileSchema } from '../../src/domain/ocsf/compile-schema.ts';
import { validateOcsfEvent } from '../../src/domain/ocsf/validate.ts';
import { tinyRawSchema } from '../support/raw-schema.ts';

const schema = compileSchema(tinyRawSchema());

function validEvent(): Record<string, unknown> {
  return {
    class_uid: 3006,
    class_name: 'Group Management',
    category_uid: 3,
    category_name: 'Identity & Access Management',
    activity_id: 3,
    activity_name: 'Add User',
    type_uid: 300603,
    time: 1764720000000,
    metadata: { version: '9.9.9' },
    user: { name: 'octo-cat', type_id: 4, type: 'Service' },
  };
}

function codesAndPaths(event: Record<string, unknown>): [string, string][] {
  return validateOcsfEvent(schema, event).map((violation) => [violation.code, violation.path]);
}

test('a valid event has no violations', () => {
  assert.deepEqual(validateOcsfEvent(schema, validEvent()), []);
});

test('an unknown class is reported and nothing else is checked', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), class_uid: 9999 }), [['UnknownClass', 'class_uid']]);
});

test('a category that does not match the class is reported', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), category_uid: 6 }), [['CategoryMismatch', 'category_uid']]);
});

test('type_uid must be class_uid times 100 plus activity_id', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), type_uid: 300601 }), [['TypeUidMismatch', 'type_uid']]);
});

test('a missing required attribute is reported', () => {
  const event = validEvent();
  delete event['time'];
  assert.deepEqual(codesAndPaths(event), [['MissingRequired', 'time']]);
});

test('a missing required attribute inside an object is reported with its path', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), metadata: {} }), [['MissingRequired', 'metadata.version']]);
});

test('an attribute the class does not define is reported', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), foo: 1 }), [['UnknownAttribute', 'foo']]);
});

test('anything under unmapped is not checked', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), unmapped: { foo: 1, bar: { baz: [] } } }), []);
});

test('a value of the wrong type is reported', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), time: '2026-01-01' }), [['WrongType', 'time']]);
  assert.deepEqual(codesAndPaths({ ...validEvent(), is_mfa: 'yes' }), [['WrongType', 'is_mfa']]);
  assert.deepEqual(codesAndPaths({ ...validEvent(), user: 'octo-cat' }), [['WrongType', 'user']]);
  assert.deepEqual(codesAndPaths({ ...validEvent(), users: { name: 'octo-cat' } }), [['WrongType', 'users']]);
});

test('array elements are checked with their index in the path', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), users: [{ name: 'octo-cat' }, { name: 7 }] }), [['WrongType', 'users[1].name']]);
});

test('an enum value the schema does not define is reported', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), user: { name: 'octo-cat', type_id: 7 } }), [['InvalidEnum', 'user.type_id']]);
});

test('a caption that does not match the enum caption is reported', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), activity_name: 'Remove User' }), [['CaptionMismatch', 'activity_name']]);
  assert.deepEqual(codesAndPaths({ ...validEvent(), class_name: 'Account Change' }), [['CaptionMismatch', 'class_name']]);
});

test('activity 99 accepts any activity name', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), activity_id: 99, activity_name: 'transfer', type_uid: 300699 }), []);
});

test('an object with none of its at_least_one attributes is reported', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), src_endpoint: {} }), [['ConstraintAtLeastOne', 'src_endpoint']]);
});

test('an object with more or fewer than one just_one attribute is reported', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), choice: { left: 'a', right: 'b' } }), [['ConstraintJustOne', 'choice']]);
  assert.deepEqual(codesAndPaths({ ...validEvent(), choice: {} }), [['ConstraintJustOne', 'choice']]);
});

test('a profile attribute needs its profile in metadata.profiles', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), cloud_region: 'eu' }), [['ProfileNotDeclared', 'cloud_region']]);
  assert.deepEqual(codesAndPaths({ ...validEvent(), metadata: { version: '9.9.9', profiles: ['cloud'] }, cloud_region: 'eu' }), []);
});

test('a required profile attribute is only required when the profile is declared', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), metadata: { version: '9.9.9', profiles: ['cloud'] } }), [['MissingRequired', 'cloud_region']]);
});

test('raw_data must be a string', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), raw_data: { a: 1 } }), [['WrongType', 'raw_data']]);
});

test('type_name must be the class caption and the activity caption, with Other for activity 99', () => {
  assert.deepEqual(codesAndPaths({ ...validEvent(), type_name: 'Group Management: Add User' }), []);
  assert.deepEqual(codesAndPaths({ ...validEvent(), type_name: 'Group Management: Remove User' }), [['CaptionMismatch', 'type_name']]);
  assert.deepEqual(codesAndPaths({ ...validEvent(), activity_id: 99, activity_name: 'transfer', type_uid: 300699, type_name: 'Group Management: transfer' }), [['CaptionMismatch', 'type_name']]);
  assert.deepEqual(codesAndPaths({ ...validEvent(), activity_id: 99, activity_name: 'transfer', type_uid: 300699, type_name: 'Group Management: Other' }), []);
});
