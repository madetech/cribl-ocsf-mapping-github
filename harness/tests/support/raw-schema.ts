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
          username_t: { type: 'string_t', observable: 4, caption: 'User Name' },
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
        user_agent: { type: 'string_t', observable: 16, caption: 'HTTP User-Agent' },
        observables: { type: 'observable', is_array: true },
        value: { type: 'string_t' },
        class_uid: { type: 'integer_t', sibling: 'class_name' },
        class_name: { type: 'string_t' },
        category_uid: { type: 'integer_t', sibling: 'category_name' },
        category_name: { type: 'string_t' },
        type_uid: { type: 'long_t', sibling: 'type_name' },
        type_name: { type: 'string_t' },
        metadata: { type: 'metadata' },
        profiles: { type: 'string_t', is_array: true },
        version: { type: 'string_t' },
        src_endpoint: { type: 'endpoint' },
        ip: { type: 'ip_t' },
        hostname: { type: 'string_t' },
        choice: { type: 'choice' },
        left: { type: 'string_t' },
        right: { type: 'string_t' },
        is_mfa: { type: 'boolean_t' },
        raw_data: { type: 'string_t' },
      },
    },
    events: {
      base_event: {
        name: 'base_event', caption: 'Base Event', category: 'other',
        attributes: {
          $include: ['profiles/cloud.json'],
          time: { requirement: 'required' },
          class_uid: { requirement: 'required' },
          class_name: { requirement: 'optional' },
          category_uid: { requirement: 'required' },
          category_name: { requirement: 'optional' },
          type_uid: { requirement: 'required' },
          type_name: { requirement: 'optional' },
          metadata: { requirement: 'required' },
          raw_data: { requirement: 'optional' },
          activity_id: { requirement: 'required', enum: { '0': { caption: 'Unknown' }, '99': { caption: 'Other' } } },
          activity_name: { requirement: 'optional' },
          unmapped: { requirement: 'optional' },
        },
      },
      'iam/iam': {
        name: 'iam', caption: 'IAM', category: 'iam', extends: 'base_event',
        attributes: { users: { requirement: 'optional' }, src_endpoint: { requirement: 'recommended' }, choice: { requirement: 'optional' }, is_mfa: { requirement: 'optional' } },
      },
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
      metadata: { name: 'metadata', attributes: { version: { requirement: 'required' }, profiles: { requirement: 'optional' } } },
      endpoint: { name: 'endpoint', attributes: { ip: { requirement: 'recommended' }, hostname: { requirement: 'recommended' } }, constraints: { at_least_one: ['ip', 'hostname'] } },
      choice: { name: 'choice', attributes: { left: { requirement: 'optional' }, right: { requirement: 'optional' } }, constraints: { just_one: ['left', 'right'] } },
      observable: {
        name: 'observable',
        attributes: { name: { requirement: 'required' }, type_id: { requirement: 'required', enum: { '0': { caption: 'Unknown' }, '99': { caption: 'Other' } } }, type: { requirement: 'optional' }, value: { requirement: 'optional' } },
      },
      user: {
        name: 'user', extends: '_entity', observable: 21, caption: 'User',
        attributes: { type_id: { requirement: 'recommended', enum: { '4': { caption: 'Service' } } }, type: { requirement: 'optional' } },
        constraints: { at_least_one: ['name', 'uid', 'type_id'] },
      },
    },
    profiles: {
      cloud: { name: 'cloud', attributes: { cloud_region: { requirement: 'required' }, users: { requirement: 'optional' } } },
    },
  };
}
