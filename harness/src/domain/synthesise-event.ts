import type { CatalogueAction } from './catalogue.ts';

const BASE_TIME = 1764720000000;

function operationType(action: string): string {
  const operation = action.split('.').slice(1).join('.');
  if (/^(create|add)/.test(operation)) return 'create';
  if (/^(destroy|delete|remove)/.test(operation)) return 'remove';
  if (operation === 'access') return 'access';
  if (operation === 'transfer') return 'transfer';
  return 'modify';
}

function placeholder(field: string, index: number): unknown {
  if (field === '@timestamp' || field === 'created_at') return BASE_TIME + index;
  if (field === 'actor_ip') return '192.0.2.1';
  if (field.startsWith('actor_is_')) return false;
  if (field.endsWith('_id')) return 1000 + index;
  return `example-${field}`;
}

export function synthesiseEvent(action: CatalogueAction, index: number): Record<string, unknown> {
  const event: Record<string, unknown> = {};
  for (const field of action.fields) event[field] = placeholder(field, index);
  event['@timestamp'] ??= BASE_TIME + index;
  event['actor'] ??= 'example-actor';
  event['action'] = action.action;
  event['operation_type'] = operationType(action.action);
  return event;
}
