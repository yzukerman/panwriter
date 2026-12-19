const { spawnSync } = require('node:child_process');

const result = spawnSync(process.execPath, [
  '--openssl-legacy-provider',
  require.resolve('react-scripts/scripts/build'),
], { stdio: 'inherit', env: { ...process.env, INLINE_RUNTIME_CHUNK: 'false' } });
if (result.error) throw result.error;
process.exit(result.status === null ? 1 : result.status);
