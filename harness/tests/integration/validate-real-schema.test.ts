import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { CachedSchemaSource } from '../../src/gateways/cached-schema-source.ts';
import { ValidateOcsfEvent } from '../../src/use-cases/validate-ocsf-event.ts';
import { cacheDir, readInputsManifest } from '../../src/delivery/inputs.ts';

const useCase = new ValidateOcsfEvent(new CachedSchemaSource(join(cacheDir, readInputsManifest().ocsfSchema.dir)));

function groupManagementEvent(): Record<string, unknown> {
  return {
    class_uid: 3006,
    class_name: 'Group Management',
    category_uid: 3,
    category_name: 'Identity & Access Management',
    activity_id: 3,
    activity_name: 'Add User',
    type_uid: 300603,
    type_name: 'Group Management: Add User',
    severity_id: 1,
    severity: 'Informational',
    status_id: 1,
    status: 'Success',
    time: 1764720000000,
    metadata: { version: '1.10.0', product: { name: 'GitHub Audit Log', vendor_name: 'GitHub' }, uid: 'doc-1', event_code: 'team.add_member' },
    actor: { user: { name: 'octo-admin', uid: '1001' } },
    group: { name: 'example-team', type: 'Team' },
    user: { name: 'octo-member', uid: '1002' },
    unmapped: { business: 'example-enterprise' },
  };
}

test('a hand-written Group Management event is valid OCSF 1.10.0', async () => {
  assert.deepEqual(await useCase.execute({ event: groupManagementEvent() }), { successful: true, errors: [], violations: [] });
});

test('the same event without group is missing a required attribute', async () => {
  const event = groupManagementEvent();
  delete event['group'];

  const response = await useCase.execute({ event });

  assert.deepEqual(response.violations.map((v) => [v.code, v.path]), [['MissingRequired', 'group']]);
});
