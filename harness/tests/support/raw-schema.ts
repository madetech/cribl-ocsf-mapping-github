import type { RawSchemaFiles } from '../../src/domain/ocsf/schema.ts';

export function tinyRawSchema(): RawSchemaFiles {
  return {
    version: '9.9.9',
    categories: { attributes: { iam: { uid: 3, caption: 'Identity & Access Management' } } },
    dictionary: {
      types: {
        attributes: {
          string_t: {}, integer_t: {}, long_t: {}, boolean_t: {}, json_t: {}, float_t: {},
          timestamp_t: { type: 'long_t' },
          ip_t: { type: 'string_t' },
          username_t: { type: 'string_t' },
        },
      },
      attributes: {
        time: { type: 'timestamp_t' },
        activity_id: { type: 'integer_t', sibling: 'activity_name' },
        activity_name: { type: 'string_t' },
        user: { type: 'user' },
        users: { type: 'user', is_array: true },
        name: { type: 'username_t' },
        uid: { type: 'string_t' },
        type_id: { type: 'integer_t', sibling: 'type', enum: { '0': { caption: 'Unknown' }, '99': { caption: 'Other' } } },
        type: { type: 'string_t' },
        cloud_region: { type: 'string_t' },
        unmapped: { type: 'object' },
      },
    },
    events: {
      base_event: {
        name: 'base_event', caption: 'Base Event', category: 'other',
        attributes: {
          $include: ['profiles/cloud.json'],
          time: { requirement: 'required' },
          activity_id: { requirement: 'required', enum: { '0': { caption: 'Unknown' }, '99': { caption: 'Other' } } },
          activity_name: { requirement: 'optional' },
          unmapped: { requirement: 'optional' },
        },
      },
      'iam/iam': { name: 'iam', caption: 'IAM', category: 'iam', extends: 'base_event', attributes: { users: { requirement: 'optional' } } },
      'iam/group_management': {
        name: 'group_management', caption: 'Group Management', extends: 'iam', uid: 6,
        attributes: {
          activity_id: { enum: { '3': { caption: 'Add User' } } },
          user: { requirement: 'required' },
        },
      },
    },
    objects: {
      _entity: { name: '_entity', attributes: { name: { requirement: 'recommended' }, uid: { requirement: 'recommended' } }, constraints: { at_least_one: ['name', 'uid'] } },
      user: {
        name: 'user', extends: '_entity',
        attributes: { type_id: { requirement: 'recommended', enum: { '4': { caption: 'Service' } } }, type: { requirement: 'optional' } },
        constraints: { at_least_one: ['name', 'uid', 'type_id'] },
      },
    },
    profiles: {
      cloud: { name: 'cloud', attributes: { cloud_region: { requirement: 'required' } } },
    },
  };
}
