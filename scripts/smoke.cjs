// Run the actual compiled main/preload/renderer with a disposable profile.
// No production smoke switches or renderer privilege changes are needed.
const { app } = require('electron');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const entry = process.argv.slice(2).find(arg => !arg.startsWith('--')) || path.join(__dirname, '../build/electron/main.js');

const profile = mkdtempSync(path.join(tmpdir(), 'panwriter-smoke-'));
app.setPath('userData', profile);
delete process.env.ELECTRON_IS_DEV;
// main.ts interprets packaged arguments as documents; the harness opens none.
process.argv = [process.argv[0]];
let finished = false;
const finish = (code, error) => {
  if (finished) return;
  finished = true;
  if (error) console.error(error);
  app.exit(code);
};
app.once('quit', () => rmSync(profile, { recursive: true, force: true }));
const timeout = setTimeout(() => finish(1, new Error('Application smoke test timed out')), 30000);
process.on('uncaughtException', error => finish(1, error));
process.on('unhandledRejection', error => finish(1, error));

app.on('web-contents-created', (_event, contents) => {
  contents.on('preload-error', (_event, _preload, error) => finish(1, error));
  contents.on('render-process-gone', (_event, details) => finish(1, details));
  contents.on('did-fail-load', (_event, code, description) => finish(1, new Error(`${code}: ${description}`)));
});

app.once('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', async () => {
    try {
      assert.equal(win.webContents.getURL().startsWith('file:'), true);
      const preferences = win.webContents.getLastWebPreferences();
      assert.equal(preferences.nodeIntegration, false);
      assert.equal(preferences.contextIsolation, true);
      assert.equal(preferences.sandbox, true);
      // Wait for React to commit without depending on a fixed startup delay.
      const result = await win.webContents.executeJavaScript(`new Promise((resolve, reject) => {
        const deadline = Date.now() + 10000;
        const check = () => {
          const editor = document.querySelector('.CodeMirror');
          if (editor && window.ipcApi) {
            resolve({ editor: !!editor.CodeMirror, toolbar: !!document.querySelector('.toolbar'),
              bridge: typeof window.ipcApi.setStateAndDispatch, node: typeof window.require });
          } else if (Date.now() > deadline) reject(new Error('Editor or preload bridge missing'));
          else setTimeout(check, 50);
        };
        check();
      })`);
      assert.deepEqual(result, { editor: true, toolbar: true, bridge: 'function', node: 'undefined' });
      clearTimeout(timeout);
      console.log(`PanWriter launch passed (${process.platform}/${process.arch}): React, CodeMirror, preload, sandbox`);
      finish(0);
    } catch (error) {
      finish(1, error);
    }
  });
});

// Optional path lets CI exercise the packaged ASAR with the same Electron runtime.
require(path.resolve(entry));
