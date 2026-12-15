// An explicit --config replaces package.json's build settings in builder 26.
// Inherit them here so the signing overlay retains files, appId and targets.
const base = require('../package.json').build;
module.exports = {
  ...base,
  mac: {
    ...base.mac,
    identity: '-',
    hardenedRuntime: true,
    notarize: false,
    entitlements: 'build-config/entitlements.mac.plist',
    entitlementsInherit: 'build-config/entitlements.mac.plist'
  }
};
