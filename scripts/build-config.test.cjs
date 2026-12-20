const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { getConfig, validateConfiguration } = require('app-builder-lib/out/util/config/config');

test('release configuration requires signing and notarization and retains packaging rules', async () => {
  const config = await getConfig(path.resolve(__dirname, '..'), 'build-config/mac-release.cjs');
  await validateConfiguration(config, null);
  assert.equal(config.appId, 'com.panwriter.app');
  assert.equal(config.publish, null);
  assert.ok(config.files.some(rule => rule.filter.includes('build/**/*')));
  assert.equal(config.forceCodeSigning, true);
  assert.equal(config.mac.identity, undefined);
  assert.equal(config.mac.hardenedRuntime, true);
  assert.equal(config.mac.notarize, true);
  assert.equal(config.mac.entitlements, 'build-config/entitlements.mac-release.plist');
  assert.equal(config.mac.entitlementsInherit, config.mac.entitlements);
});

test('real builder loads ad-hoc configuration without losing application packaging rules', async () => {
  const config = await getConfig(path.resolve(__dirname, '..'), 'build-config/mac-adhoc.cjs');
  await validateConfiguration(config, null);
  assert.equal(config.appId, 'com.panwriter.app');
  assert.equal(config.extends, null);
  assert.equal(config.publish, null);
  assert.ok(config.files.some(rule => rule.filter.includes('build/**/*')));
  assert.ok(config.fileAssociations.some(association => association.ext === 'md'));
  assert.equal(config.mac.identity, '-');
  assert.equal(config.mac.hardenedRuntime, true);
  assert.equal(config.mac.notarize, false);
  assert.equal(config.mac.entitlements, 'build-config/entitlements.mac.plist');
  assert.equal(config.mac.entitlementsInherit, config.mac.entitlements);
});
