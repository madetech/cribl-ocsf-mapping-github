import { test } from 'node:test';
import assert from 'node:assert/strict';
import { releaseVersion } from '../../src/delivery/release-tag.ts';

test('releaseVersion returns the version when the tag is v plus the pack version', () => {
  assert.equal(releaseVersion('v0.1.0', '0.1.0'), '0.1.0');
  assert.equal(releaseVersion('v12.30.4', '12.30.4'), '12.30.4');
});

test('releaseVersion refuses a tag that names another version', () => {
  assert.throws(() => releaseVersion('v0.2.0', '0.1.0'), /^Error: tag v0\.2\.0 does not match pack\/package\.json version 0\.1\.0$/);
});

test('releaseVersion refuses a tag that is not v<major>.<minor>.<patch>', () => {
  for (const tag of ['0.1.0', 'v0.1', 'v0.1.0-rc.1', 'release-0.1.0', 'v0.1.0 ']) {
    assert.throws(() => releaseVersion(tag, '0.1.0'), (error: Error) => error.message === `tag ${tag} is not v<major>.<minor>.<patch>`, tag);
  }
});
