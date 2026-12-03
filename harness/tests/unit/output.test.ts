import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffEvents, normaliseOutput } from '../../src/domain/output.ts';

test('normaliseOutput removes Cribl internal, Cribl metadata and source fields', () => {
  const normalised = normaliseOutput({
    class_uid: 3004,
    __packId: 'p',
    __ocsf_mapped: true,
    cribl_pipe: 'x',
    cribl_route: 'y',
    _time: 1,
    host: 'h',
    source: 's',
    sourcetype: 'st',
    index: 'i',
  });

  assert.deepEqual(normalised, { class_uid: 3004 });
});

test('diffEvents is empty for equal events regardless of key order', () => {
  assert.deepEqual(diffEvents({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }), []);
});

test('diffEvents names nested object paths that differ', () => {
  assert.deepEqual(diffEvents({ metadata: { uid: 'a', version: '1' } }, { metadata: { uid: 'b', version: '1' } }), ['metadata.uid']);
});

test('diffEvents names missing and extra keys', () => {
  assert.deepEqual(diffEvents({ a: 1, b: 2 }, { a: 1, c: 3 }), ['b', 'c']);
});

test('diffEvents names array elements that differ, and length differences', () => {
  assert.deepEqual(diffEvents({ o: [{ v: 1 }, { v: 2 }] }, { o: [{ v: 1 }, { v: 3 }] }), ['o[1].v']);
  assert.deepEqual(diffEvents({ o: [1] }, { o: [1, 2] }), ['o[1]']);
});

test('diffEvents treats a type change as a difference at that path', () => {
  assert.deepEqual(diffEvents({ a: { b: 1 } }, { a: 'x' }), ['a']);
  assert.deepEqual(diffEvents({ a: 1 }, { a: '1' }), ['a']);
});
