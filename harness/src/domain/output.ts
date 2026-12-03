type Fields = Record<string, unknown>;

const transportFields = new Set(['_time', 'host', 'source', 'sourcetype', 'index']);

export function isTransportField(name: string): boolean {
  return name.startsWith('__') || name.startsWith('cribl') || transportFields.has(name);
}

export function normaliseOutput(event: Fields): Fields {
  return Object.fromEntries(Object.entries(event).filter(([name]) => !isTransportField(name)));
}

function isPlainObject(value: unknown): value is Fields {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function differences(expected: unknown, actual: unknown, path: string): string[] {
  if (Array.isArray(expected) && Array.isArray(actual)) {
    const length = Math.max(expected.length, actual.length);
    return Array.from({ length }, (_, index) => differences(expected[index], actual[index], `${path}[${index}]`)).flat();
  }
  if (isPlainObject(expected) && isPlainObject(actual)) {
    const keys = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
    return keys.flatMap((key) => differences(expected[key], actual[key], path === '' ? key : `${path}.${key}`));
  }
  return Object.is(expected, actual) ? [] : [path];
}

export function diffEvents(expected: Fields, actual: Fields): string[] {
  return differences(expected, actual, '');
}
