# Developing and building this PanWriter fork

Develop on Linux; build the native Apple Silicon installer on macOS. The renderer remains React 18 with CodeMirror 5, CRA builds the renderer, TypeScript compiles `electron/` into `build/electron/`, and electron-builder creates installers. No document features or formats are changed by this setup.

## Toolchain and dependency compatibility

Use **Node 24.12.0**, as already pinned by `package.json`'s Volta configuration. With Volta installed:

```sh
volta run --node 24.12.0 --bundled-npm node --version
volta run --node 24.12.0 --bundled-npm npm --version
volta run --node 24.12.0 --bundled-npm npm ci --legacy-peer-deps
```

The examples below use `npm` assuming this Node version is active. If another global Node/npm takes precedence in your PATH, prefix commands with `volta run --node 24.12.0 --bundled-npm`. CI installs the same Node version with setup-node. Keep `package-lock.json`; do not run `npm update`, replace it, or run automated audit fixes as setup steps. GitHub/npm access is needed for installation, and GitHub release downloads are needed for Electron and packaging tools. Proxy users must allow those downloads.

Existing dependency conflicts (not caused by this build setup):

- React/React DOM are locked at 18.2.0; react-codemirror2 7.2.1 declares React `>=15.5 <=16.x`.
- React Scripts 5.0.1 declares TypeScript 3/4 compatibility; the fork already locks TypeScript 5.9.3.
- React type packages remain on the 16.x line. These versions are preserved.

Always use `npm ci --legacy-peer-deps` (the existing `.npmrc` also enables legacy peer handling). No dependency upgrades, downgrades, or replacements are necessary. `@jest/globals` used in tests is already supplied by the locked CRA/Jest toolchain. The build scripts retain the existing OpenSSL legacy provider option.

The clean install's npm audit snapshot reported 125 existing vulnerabilities (9 low, 53 moderate, 57 high, 6 critical). No dependencies or lockfile versions changed in this work. Treat dependency remediation as separate work; do not run `npm audit fix --force` as part of the build workflow.

## Linux system dependencies

Use a normal desktop user, not root. A graphical X11/Wayland session is required for interactive development; Xvfb provides a display for automated tests. The following includes development tools, Electron runtime libraries, packaging utilities, fonts, and the optional Pandoc integration. No system-wide Electron, React, or TypeScript installation is needed.

Ubuntu 24.04 LTS (x86-64):

```sh
sudo apt-get update
sudo apt-get install -y git curl ca-certificates build-essential python3 pkg-config \
  unzip zip xz-utils file binutils fonts-dejavu-core \
  libgtk-3-0t64 libnss3 libnspr4 libasound2t64 libgbm1 libdrm2 \
  libatk-bridge2.0-0t64 libatk1.0-0t64 libcups2t64 libdbus-1-3 \
  libx11-6 libx11-xcb1 libxcb1 libxcomposite1 libxdamage1 libxext6 \
  libxfixes3 libxrandr2 libxrender1 libxss1 libxtst6 libxkbcommon0 \
  libfuse2t64 xvfb xauth pandoc
```

On Ubuntu 22.04, use `libgtk-3-0`, `libasound2`, `libatk-bridge2.0-0`, `libatk1.0-0`, `libcups2`, and `libfuse2` in place of the corresponding `t64` names. Ubuntu 24.04 is the CI baseline; package names on other versions may differ.

Fedora Workstation (x86-64):

```sh
sudo dnf install -y git curl ca-certificates gcc gcc-c++ make python3 pkgconf-pkg-config \
  unzip zip xz file binutils dejavu-sans-fonts \
  gtk3 nss nspr alsa-lib mesa-libgbm libdrm atk at-spi2-atk cups-libs dbus-libs \
  libX11 libxcb libXcomposite libXdamage libXext libXfixes libXrandr \
  libXrender libXScrnSaver libXtst libxkbcommon \
  fuse-libs xorg-x11-server-Xvfb xorg-x11-xauth pandoc
```

`fuse-libs` supplies libfuse.so.2 for AppImages; FUSE3 alone is insufficient. If FUSE mounting is unavailable, use the extraction alternative below. On newer Fedora releases where ATK is consolidated into at-spi2-core, DNF resolves the provider; `dnf provides '*/libatk-bridge-2.0.so.0'` identifies the runtime package if needed. Do not disable SELinux or AppArmor globally to run the app. `ldd node_modules/electron/dist/electron` should show no missing libraries.

Pandoc is optional for editing, preview, and printing; it is required for most import/export formats and is not bundled into installers. PDF export through Pandoc may additionally require a TeX installation; Print/PDF uses Electron's print flow instead. Build tools support dependency installation/rebuilds; the app adds no native module requirement.

## Local development and verification

```sh
git clone git@github.com:yzukerman/panwriter.git
cd panwriter
npm ci --legacy-peer-deps
npm run electron:dev
```

The development command starts CRA, waits for port 3000, compiles Electron, and opens the app with DevTools. Stop it with Ctrl+C. `npm start` alone runs the browser-only renderer at port 3000. Electron main/preload changes require recompilation and an Electron restart; renderer changes use CRA refresh.

Run checks and a production launch:

```sh
npm run typecheck
npm run lint
npm run lint:electron
npm run test:ci
npm run test:build-config
node --check scripts/smoke.cjs
GENERATE_SOURCEMAP=false CI=true npm run electron:build
npm run smoke
```

The smoke harness starts the real compiled main process, preload, and production renderer with a disposable userData directory. It asserts the editor and toolbar mount, the bridge is exposed, renderer Node access is absent, and sandbox/contextIsolation preferences are enabled, then exits automatically with a nonzero status on failure or timeout. It does not modify documents or add application smoke-test code. It reads settings through the existing separate `PanWriterUserData` settings path; missing settings/history warnings on a fresh profile are normal.

For a headless Linux session:

```sh
xvfb-run -a npm run smoke
```

Some Ubuntu hosted runners restrict unprivileged namespaces. CI uses `--no-sandbox` **only for disposable smoke-test processes**, never in packaged application launch scripts. This disables Chromium's OS sandbox for that test even though the BrowserWindow preference remains enabled. Local Fedora verification used the sandbox without this exception. On a workstation, prefer fixing the distribution's per-application sandbox policy rather than disabling sandbox protection. Do not run the app as root.

The locked `markdown-it-gridtables` package contains source maps referencing absent source files. Ordinary builds succeed with warnings. CRA treats warnings as errors with `CI=true`; CI sets `GENERATE_SOURCEMAP=false` for its production build, which avoids those map warnings while retaining strict error handling. This omits renderer source maps only; no package updates or blanket `CI=false` workaround are used. The old Browserslist database and transitive Node deprecation warnings are also existing toolchain issues.

## Linux x86-64 AppImage

```sh
npm run dist:linux
```

Output: `dist/PanWriter-0.8.10-linux-x86_64.AppImage` (version follows package.json; builder renders the AppImage x64 architecture as `x86_64`). If already built, `npm run package:linux` packages the current `build/` without recompiling. Build on Linux x86-64; an AppImage bundles Electron but still uses host libc and desktop libraries. CI's Ubuntu 24.04 baseline does not guarantee operation on older distributions.

Install/run as your user:

```sh
mkdir -p ~/Applications
cp dist/PanWriter-0.8.10-linux-x86_64.AppImage ~/Applications/
chmod +x ~/Applications/PanWriter-0.8.10-linux-x86_64.AppImage
~/Applications/PanWriter-0.8.10-linux-x86_64.AppImage
```

Without FUSE, extract into a new empty directory and run the extracted app:

```sh
./PanWriter-0.8.10-linux-x86_64.AppImage --appimage-extract
./squashfs-root/AppRun
```

For packaged-code automation after `package:linux`:

```sh
npm run smoke -- dist/linux-unpacked/resources/app.asar/build/electron/main.js
```

This exercises the packaged ASAR using the installed matching Electron runtime. It complements, but does not replace, manually opening the AppImage itself to check FUSE, desktop integration, and permissions.

## macOS Apple Silicon DMG, without an Apple Developer account

Build on an Apple Silicon Mac, or use the GitHub Actions job from Linux. Linux cannot validate macOS codesign, DMG mounting, or Gatekeeper behavior. Install Xcode Command Line Tools (`xcode-select --install`), Git, Node 24.12.0, and optionally Pandoc (`brew install pandoc`). Confirm `uname -m` reports `arm64` and Node reports `process.arch === 'arm64'`; avoid an x64 Node running under Rosetta.

```sh
npm ci --legacy-peer-deps
npm run typecheck
npm run test:ci
npm run dist:mac
```

Output: `dist/PanWriter-0.8.10-mac-arm64.dmg`. `npm run package:mac` packages an existing build. It explicitly selects ARM64 and DMG; the upstream broader target configuration is retained for other manual builds. There is no claim that the DMG is universal.

`build-config/mac-adhoc.cjs` explicitly inherits the existing builder settings and overlays identity `-`, hardened runtime, notarization disabled, and JIT/library-validation entitlements from `build-config/entitlements.mac.plist`. An external builder config replaces package.json's build field, so this inheritance is essential and is checked with the real builder loader by `npm run test:build-config`. It needs no paid account or secrets. The library-validation entitlement allows Electron's frameworks to load with an ad-hoc identity; this is less restrictive than a fully provisioned distribution build. Ad-hoc signing does not establish a trusted developer identity and does not make Gatekeeper accept a downloaded app automatically. See [electron-builder v26 signing guidance](https://www.electron.build/v26/docs/features/code-signing/code-signing-mac/).

Open the DMG, drag PanWriter.app into `/Applications` (or `~/Applications`), eject the DMG, and open the installed app. Back up any existing PanWriter.app before replacing it. The bundle ID/product name remain unchanged to preserve user-data locations, so upstream and fork installations are not isolated profiles. Quit another copy before testing.

For a trusted build blocked by Gatekeeper, attempt to open it and use **System Settings → Privacy & Security → Open Anyway** if offered. If macOS describes a trusted ad-hoc artifact as damaged and offers no override, inspect its signature first. For your own verified build only, quarantine can be removed specifically from the installed app:

```sh
codesign --verify --deep --strict --verbose=2 /Applications/PanWriter.app
codesign --display --verbose=2 /Applications/PanWriter.app
xattr -dr com.apple.quarantine /Applications/PanWriter.app
```

Do not disable Gatekeeper globally. A valid ad-hoc signature still normally fails a Developer ID assessment (`spctl --assess`); that is not a notarization success. Organization-managed Macs may prohibit overrides. Manually test the artifact downloaded from Actions on the target Mac: quarantine behavior differs from an app built locally.

### Optional Developer ID signing and notarization

This is a separate, manual path. It is not required or configured with secrets in CI. With a Developer ID Application identity in your keychain, run the base builder without the ad-hoc overlay:

```sh
npm run electron:build
npx --no-install electron-builder --mac dmg --arm64 --publish never \
  -c.mac.identity="Developer ID Application: YOUR NAME (TEAMID)" \
  -c.mac.hardenedRuntime=true -c.mac.notarize=true
```

Supply notarization credentials privately using the variables supported by the installed builder, e.g. `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID`, or API-key credentials. Never commit certificates, passwords, or local credential files. Set `CSC_LINK` / `CSC_KEY_PASSWORD` only when importing a certificate rather than using the keychain. Ensure `CSC_IDENTITY_AUTO_DISCOVERY` is unset/true for this optional path. Use `codesign --verify --deep --strict`, `spctl --assess --type execute`, and `xcrun stapler validate` on the output; inspect build logs for skipped signing/notarization. Neither this command nor the CI workflow publishes a release.

## GitHub Actions and downloads

`.github/workflows/build.yml` runs on pull requests, pushes to `main`/`master`, and **workflow_dispatch**. Each OS runs static analysis, four initial Markdown/YAML regression tests, the builder configuration test, production compilation, an actual renderer/preload launch smoke test, packaging, and a packaged-ASAR smoke test. Linux uses Ubuntu 24.04 x64; macOS uses `macos-15` ARM64 and explicitly asserts runner architecture before installing dependencies. Runner labels follow the [GitHub runner image inventory](https://github.com/actions/runner-images); review this label when GitHub retires macOS 15.

The macOS job also verifies the app's ad-hoc signature and ARM64 binary. The packaging step enables `CSC_FOR_PULL_REQUEST` only on macOS, because electron-builder otherwise skips signing for PR events. This is ad-hoc signing with identity `-`, without certificates or signing secrets; strict verification remains enabled. No developer credentials are read. Workflows use read-only repository permissions and `pull_request`, not `pull_request_target`; untrusted PR builds receive no signing/release secrets. Actions artifact storage is separate from GitHub Releases. Every package command uses `--publish never`, and builder publish configuration is disabled. The legacy `release` script now only builds local installers.

To request installers from Linux:

1. Push this workflow to the fork. Enable GitHub Actions in the fork if disabled. GitHub must know the workflow on the default branch before manual dispatch is available.
2. In GitHub, open **Actions → Build and test → Run workflow**, choose a branch, and start it. Or use `gh workflow run build.yml --ref YOUR_BRANCH`.
3. Open the completed run and download **panwriter-macos-arm64-RUN_NUMBER** and **panwriter-linux-x64-RUN_NUMBER** under Artifacts. Unzip each artifact before installing; downloads normally require GitHub sign-in. Artifacts expire after 14 days. For CLI downloads: `gh run download RUN_ID -n ARTIFACT_NAME`.

Fork PRs may require a maintainer to approve the run. Private repositories may incur hosted macOS runner charges or have account-specific runner limits; ad-hoc signing avoids Apple account fees, not GitHub usage limits. No workflow creates GitHub releases or publishes installers automatically. The existing CircleCI config is retained as a legacy compilation check; it does not replace this native macOS workflow.

## Update safety

Fork builds never load or invoke `electron-updater`; old `settings.yaml` values such as `autoUpdateApp: true` cannot re-enable upstream checks. The setting is retained for compatibility and defaults to false. The dependency remains locked to avoid unrelated dependency churn. Builder publish metadata is disabled, and all distribution scripts pass `--publish never`. Install new fork artifacts manually. Reintroducing updates later requires an explicit fork-owned feed and a separate reviewed change.

## Verification record and remaining manual checks

Verified locally on Fedora 45 x86-64 using Node 24.12.0 and bundled npm 11.6.2: clean `npm ci --legacy-peer-deps`, TypeScript checks, renderer and Electron ESLint, four regression tests, the real builder configuration/schema test, production renderer/Electron compilation (including strict CI mode without source maps), and a real Linux GUI launch with CodeMirror/preload and sandbox enabled. Generated the approximately 142 MiB `dist/PanWriter-0.8.10-linux-x86_64.AppImage`; its packaged-ASAR launch test also passed. The actual AppImage was separately exercised using its extraction runtime. Fedora runtime emitted nonfatal Wayland color-management messages. Missing fresh-profile settings/history were expected. `package-lock.json` is unchanged.

The GitHub-hosted workflow has not been run from this local checkout, and no macOS DMG or GitHub artifact upload has been produced locally. Push the configuration and run the native macOS job to generate the DMG. Linux package generation is verified; installation through FUSE and the macOS-specific checks below remain manual.

One pre-existing packaged-main limitation was observed while experimenting with automated launch flags: `electron/main.ts` treats all command-line arguments as candidate filenames and may open no window when given only Chromium flags. The committed harness avoids that path by loading the compiled entry explicitly; it does not change application argument handling. Launch installed packages normally for manual verification. No argument-handling fix is included in this environment setup.

Not established by Linux checks or an ASAR harness: native signed-app execution on Apple Silicon, downloaded DMG Gatekeeper/quarantine behavior, Finder associations/open-file handling, all-windows-closed/Dock activation, Cmd+Q/save/cancel, recent-document persistence, native dialogs/printing, and Pandoc discovery from a Finder-launched installed app. Verify those on the target Mac after downloading the artifact. The earlier feature implementation plan remains a plan; word counts, readability, and recent-document repairs are not implemented here.
