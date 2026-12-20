const base = require('../package.json').build;

module.exports = {
  ...base,
  forceCodeSigning: true,
  mac: {
    ...base.mac,
    hardenedRuntime: true,
    notarize: true,
    entitlements: 'build-config/entitlements.mac-release.plist',
    entitlementsInherit: 'build-config/entitlements.mac-release.plist'
  }
};
