import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileSchema } from '../../src/domain/ocsf/compile-schema.ts';
import { ValidateOcsfEvent } from '../../src/use-cases/validate-ocsf-event.ts';
import { tinyRawSchema } from '../support/raw-schema.ts';

const schemaSource = { load: async () => compileSchema(tinyRawSchema()) };

test('a valid event is successful with no errors', async () => {
  const useCase = new ValidateOcsfEvent(schemaSource);

  const response = await useCase.execute({
    event: { class_uid: 3006, category_uid: 3, activity_id: 3, type_uid: 300603, time: 1, metadata: { version: '9.9.9' }, user: { name: 'octo-cat' } },
  });

  assert.deepEqual(response, { successful: true, errors: [], violations: [] });
});

test('an invalid event lists each violation code once', async () => {
  const useCase = new ValidateOcsfEvent(schemaSource);

  const response = await useCase.execute({
    event: { class_uid: 3006, category_uid: 3, activity_id: 3, type_uid: 300603, metadata: {}, user: { name: 'octo-cat' } },
  });

  assert.equal(response.successful, false);
  assert.deepEqual(response.errors, ['MissingRequired']);
  assert.deepEqual(response.violations.map((v) => v.path).sort(), ['metadata.version', 'time']);
});
