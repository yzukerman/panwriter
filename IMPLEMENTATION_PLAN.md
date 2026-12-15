# PanWriter statistics and recent-document implementation plan

Reviewed 2026-12-14. This is a code review and implementation plan only; no application source changes are included.

## Scope and constraints

Add live document and selection word counts, character counts with/without whitespace, and English Flesch–Kincaid Grade Level and Flesch Reading Ease estimates. Repair persistence of Open Recent on macOS. Retain React, CodeMirror 5, the reducer-based architecture, existing visual language, Markdown/YAML serialization, and existing preview/export behavior. Statistics must never mark a document dirty or enter saved Markdown, exports, IPC document payloads, or persistent settings.

## Existing architecture and source map

| Area | Relevant files | Current behavior / integration point |
| --- | --- | --- |
| Renderer bootstrap | `src/index.tsx`, `src/components/App/App.tsx` | React app; `useReducer(appStateReducer, initialState)`; optional `window.ipcApi` supports browser-only website mode. App owns editor, toolbar, metadata editor, and preview. |
| Document state | `src/appState/AppState.ts`, `Action.ts`, `appStateReducer.ts` | `Doc.md` is the full source; `yaml`, `bodyMd`, `meta`, and `html` are derived. Editor changes dispatch `setMdAndRender`, parse YAML, and set dirty state. Metadata edits are serialized on closing the metadata editor. |
| Editor | `src/components/Editor/Editor.tsx`, `Editor.css`, `codemirror.css` | Controlled `react-codemirror2` wrapper over CodeMirror 5. `onBeforeChange` dispatches Markdown. `editorDidMount` registers scrolling, indentation rendering, search, and formatting commands. No current statistics or selection state. |
| Markdown | `src/renderPreview/convertMd.ts`, `convertYaml.ts` | `markdown-it` plus `markdown-it-pandoc`; YAML parsed with `js-yaml`. Preview conversion installs source-line mapping and local-image rewriting on a mutable parser. Do not call `convertMd` for statistics. |
| Preview | `src/renderPreview/renderPreview.ts`, `renderPreviewImpl.ts`, `scrolling.ts`, templates | Asynchronous plain/paged preview; preview mutates `doc.html`. App triggers it from document/split/pagination dependencies. Statistics must not depend on preview completing or being visible. |
| UI | `src/components/Toolbar/Toolbar.tsx`, `Toolbar.css`, `src/components/App/App.css` | Fixed, hover-revealed 40px toolbar, centered filename, native-style window controls; light/dark CSS variables. Flex layout has full-height editor/preview; editor find bar is fixed at bottom. |
| Main lifecycle/menu | `electron/main.ts` | One BrowserWindow per document; macOS `open-file`, ready, activate, close, and quit handling. Custom Open Recent submenu rebuilt by asynchronous `setMenu`. |
| File operations | `electron/file.ts`, `electron/pandoc/import.ts` | Successful open/save calls `addToRecentFiles` without awaiting it. Imports produce an unsaved Markdown document and do not enter recents. Save does not explicitly rebuild menus. |
| Recent persistence | `electron/recentFiles.ts` | JSON array at `app.getPath('userData')/recentFiles.json`, memory cache, deduplication by exact string, most-recent-first, maximum 15. |
| Privilege boundary | `electron/preload.ts`, `ipc.ts` | Context bridge; main filesystem/dialog operations; nodeIntegration disabled, contextIsolation and renderer sandbox enabled. No new statistics IPC is required. |
| Build | `package.json`, `package-lock.json`, both `tsconfig.json` files, `.circleci/config.yml` | CRA renderer build, separate CommonJS Electron compilation, electron-builder packages only `build/**/*`. CircleCI uses Linux builder image `:18` and builds application code, not macOS artifacts. |

CodeMirror wrapper declarations installed locally expose `onCursorActivity`, `onSelection`, and `editorWillUnmount`. Prefer `onCursorActivity(editor)` for committed selection changes and `editor.listSelections()` / `getSelections()` for multiple ranges; retain `onBeforeChange` for the controlled value. Do not infer selection solely from keystrokes or mouse events. Selection also changes through search, commands, undo/redo, and programmatic edits.

## Baseline and existing dependency issues

Lockfile versions: React/React DOM 18.2.0, react-codemirror2 7.2.1, CodeMirror 5.61.0, React Scripts 5.0.1, TypeScript 5.9.3, Electron 39.2.7, electron-builder 26.4.0. Preserve them.

Existing conflicts, unrelated to these features:

- react-codemirror2 declares React `>=15.5 <=16.x`; the app uses React 18.2.0.
- React Scripts declares TypeScript `^3.2.1 || ^4`; the fork locks 5.9.3.
- React and React DOM type packages are on the 16.x line despite the React 18 runtime. This is a compatibility risk, not evidence of a newly introduced failure.
- `.npmrc` already exists as an untracked user file with `legacy-peer-deps=true`; preserve it. README still shows plain `npm ci`, and its distribution example `npm dist` should be `npm run dist`.
- Volta pins Node 24.12.0, while CI names a Node 18 builder image. Record actual runtimes when validating; do not silently change toolchains.

Always install with `npm ci --legacy-peer-deps`. Do not replace or upgrade/downgrade React or CodeMirror to resolve these conflicts. Report any new dependency conflict separately, with its introducing change.

Read-only baseline checks run against installed dependencies: `npm run tsc -- --noEmit` passed; `npm exec -- tsc -p electron --noEmit` passed; `CI=true npm test -- --watchAll=false --passWithNoTests` exited successfully with **no tests found**. No test/spec files were found under `src` or `electron`; no dedicated Electron test runner, DOM testing library, E2E setup, or macOS CI is configured. A full production build, Electron launch, packaging, and macOS reproduction were not performed during this review.

## Proposed statistics contract

Make these defaults explicit in tests and user-facing help before wiring the UI:

1. **Counts use exact editor source.** Entire-document counts include Markdown syntax, YAML, code, and URLs. Selection counts cover exactly selected source. This makes counts predictable when copying text and avoids changing semantics across preview modes. Label this as source counting; readability uses prose as described below.
2. Count words as Unicode letter/number runs, retaining internal apostrophes and hyphens when surrounded by letters/numbers. Punctuation-only and emoji-only sequences are not words. Treat this as a documented tokenizer, not a claim of linguistically correct segmentation for all languages; CJK/Thai require language-specific segmentation outside this initial English readability scope.
3. Count characters as Unicode code points, not UTF-16 units. Normalize neither source nor line endings beyond what CodeMirror already provides; newlines count in the with-whitespace total. “Without spaces” means excluding all Unicode whitespace (spaces, tabs, line breaks, nonbreaking spaces); show that definition in help. Combining marks and emoji sequences may contain multiple code points; do not label this a grapheme count.
4. For multiple nonempty selections, aggregate counts over ranges separately so artificial separators do not increase character counts or merge words. Ignore empty carets. Use CodeMirror's normalized ranges so overlapping selections are not double-counted. Collapse selection results immediately when no text is selected.
5. **Readability uses extracted English prose**, not raw syntax. Use an independent, parse-only `markdown-it-pandoc` instance and a token walker, not rendered HTML/DOM or the preview parser. Strip recognized document YAML front matter; include headings, paragraphs, list/table/definition text, visible link labels, and footnote prose once. Exclude code blocks/inline code, math, markup/attributes, raw HTML blocks, image destinations/alt text, and link destinations. Preserve block boundaries to prevent accidental word/sentence merging. Inventory plugin token types and pin fixtures for supported Pandoc constructs. Do not parse arbitrary HTML into a live document.
6. For selected prose, parse selected fragments, with full-document offsets used to exclude recognized front matter. Incomplete Markdown fragments are best-effort; document that context-dependent links/footnotes may differ from whole-document extraction. Analyze each disjoint range separately and aggregate word/sentence/syllable totals; never invent a sentence spanning unselected text.
7. Grade = `0.39 × (words / sentences) + 11.8 × (syllables / words) − 15.59`. Ease = `206.835 − 1.015 × (words / sentences) − 84.6 × (syllables / words)`. These word totals are prose totals and can differ from source counts. Round only for display (one decimal); do not clamp valid negative grades or Ease scores outside 0–100.
8. Use deterministic sentence segmentation with fixtures for abbreviations, initials, decimals, ellipses, punctuation clusters, paragraphs, and trailing unpunctuated prose. A nonempty trailing prose fragment counts as a sentence. If there are no analyzable words/sentences, display `N/A`, never NaN/Infinity. Short samples remain estimates, with a short-text caveat. For known non-English document language metadata, show readability as unavailable; otherwise label results “English estimate” rather than pretending to detect language reliably.

## Recent-document diagnosis and intended repair

The following are code-backed risks, **not a confirmed macOS reproduction**:

- `openFile`/`saveFile` fire and forget persistence. Opening then quitting can race a pending write; menu reads can precede it.
- `addToRecentFiles` returns the write Promise inside `try` without `await`, so asynchronous write rejections bypass that local catch. `clearRecentFiles` also discards its Promise.
- Persistence does not explicitly create the containing directory, validate parsed JSON as a string array, or write atomically. First-run directory timing, malformed/truncated files, and permissions can break the flow. The directory may already be created by Electron; verify rather than assume this is the cause.
- Concurrent read-modify-write operations can lose entries or race Clear Menu. The cache is updated before disk success. Multiple asynchronous `setMenu` calls can install older snapshots after newer ones.
- Saves/Save As add entries but do not directly refresh the menu. Clear Menu is disabled when no window is open, although macOS keeps the application menu alive.
- No `app.addRecentDocument` / `app.clearRecentDocuments` calls or native `recentDocuments` role exist. The custom JSON submenu and macOS Dock/system recents are separate mechanisms; missing native integration alone does not explain JSON loss.
- Storage follows Electron's userData identity, unlike settings in `PanWriterUserData`. Development versus packaged identity, changed app names, or another installation can make an existing history appear lost. App translocation alone is not proof of a changed userData path. Record the resolved path in each reproduction.

Keep the existing JSON filename, location, schema, 15-entry limit, and custom menu as the authoritative cross-platform list. Load and validate once after readiness on macOS; serialize mutations through a main-process queue, create the parent directory, and commit via a unique temporary file and same-directory rename. Await operations with explicit failure handling; retain the prior valid file on a failed commit. Missing storage is a normal empty state; malformed storage should be preserved for diagnosis with a bounded warning, not crash startup. Do not expose full history in telemetry.

After a successful document read/write, await history registration and rebuild the menu from the resulting authoritative snapshot. History failure must not turn a successful document operation into “could not open/save file.” Clear must be queued, awaited, and refresh the menu even with zero windows. Prevent stale asynchronous menu builds using a generation check or serialized menu update. Preserve existing unsaved-import behavior; only a subsequently saved Markdown path enters this list.

Drain outstanding history work during graceful quit without bypassing existing save/cancel prompts or recursively blocking quit. Atomic commits protect the prior file during interruption; do not promise completion of an operation interrupted by force quit. A per-process queue alone does not solve concurrent Windows/Linux instances: preserve reread-before-mutation behavior and explicitly test it; if strict cross-process ordering is required, add a narrowly scoped lock with stale-lock recovery rather than silently adding a single-instance restriction.

On macOS, synchronize successful registrations with `app.addRecentDocument` and clearing with `app.clearRecentDocuments` as a secondary OS integration; keep native failures isolated from JSON persistence. Do not switch the existing menu to the native role or change its visual design. Electron documents this separation in [Recent Documents](https://www.electronjs.org/docs/latest/tutorial/recent-documents/).

## Independent, testable development tasks

| Task | Changes / boundary | Dependencies | Acceptance and tests |
| --- | --- | --- | --- |
| A. Statistics core | New pure `src/statistics/textStatistics.ts` and fixtures; define the count contract and result types. | None | Exact empty/whitespace, apostrophe/hyphen, punctuation, numbers, emoji, combining mark, Unicode whitespace, CRLF, and multi-range fixtures; no input mutation. |
| B. Prose/readability core | New `src/statistics/prose.ts` and `readability.ts`; independent parser, token walker, sentence and syllable functions. | A's shared types | Markdown/Pandoc/YAML fixtures; malformed source never throws into editor; hand-calculated formula fixtures and independently reviewed English syllable examples; zero denominators and extreme scores. Verify source counts and prose scores intentionally differ. |
| C. Editor selection adapter | Add a callback prop to `Editor.tsx`; use committed cursor/selection events; publish ordered ranges/text and reset on document replacement. | A's types | Mock CodeMirror to test mouse/keyboard/programmatic selection, multiple ranges, collapse, replace/undo/redo, and unmount/remount. Verify change ordering against real CodeMirror; never change cursor or controlled value while reading. |
| D. Statistics state/controller | Add `src/statistics/useDocumentStatistics.ts`; App-local derived state and selection snapshot keyed to current `doc.md`. Memoize document analysis by source; update selection independently. | A, B, C | Typing, paste, initDoc, metadata serialization, and replacement update correctly; selection-only changes do not trigger preview or dirty actions. Cancel stale scheduled work and clear stale selection on replacement. |
| E. Statistics UI | New small `DocumentStatistics` component/CSS, wired in App. | D; may build initially against fixture props | Subtle bottom status strip using existing fonts/colors; word total visible continuously; keyboard-accessible details show all document/selection metrics side by side, labeled unambiguously. Test light/dark, narrow windows, zoom, editor/split/preview-only, metadata mode, scrolling, and find-bar overlap. |
| F. Recent history repository | Harden `electron/recentFiles.ts`; injectable storage/path boundary for tests, queued atomic mutations, validation and errors. | None | Temporary-directory tests: fresh profile, restart/reload, dedupe/order/cap, corrupt/nonarray/mixed JSON, denied writes, failed rename, concurrent additions, add/clear ordering; retain valid file on failure. |
| G. Lifecycle/menu/native integration | Update `electron/file.ts` / `main.ts`; await registration independently of file success, refresh menus deterministically, quit drain, native macOS synchronization. | F | Mock Electron for successful/failed opens/saves, Save As, Clear without windows, stale menu races, startup file events, and save/cancel/quit. Native failures must not reject file operations. |
| H. Release and regression verification | Document commands and macOS smoke procedure; minimal packaging adjustments only if evidence requires them. | E, G | Production build plus signed/notarized ARM64 package checks and clean/upgrade profile restart scenario below. Preserve file bytes and preview/export output. |

Tasks A/B and F are independent workstreams; C can use a typed callback stub, E can use fixture data, and G can use a repository mock. Each task should land with its focused tests. No framework migration or broad refactor is needed.

For D, coalesce rapid updates over at most roughly 100–150ms and analyze only the latest text, while clearing a collapsed selection immediately. Target final displayed values within 150ms on a representative 100k-character document; measure on ARM64 with typing, paste, and select-all. Avoid rescanning the whole document on cursor movement. Begin with pure functions and memoization; introduce a worker only if measured latency requires it. Large pathological Markdown must not cause unbounded repeated analysis.

For E, reserve actual layout space rather than covering the last line or preview. Current `100vh` editor sizing, full-width `.app > *` rule, bottom search dialog, and hidden editor modes need narrowly scoped CSS changes. Preserve toolbar behavior and filename alignment. The details control must use `no-drag`, expose expanded state, support Escape/focus return, and avoid screen-reader announcements on every keystroke. Hide selection results when the editor/metadata editing mode makes them stale, while retaining document totals.

## Test infrastructure and dependencies

Use CRA's existing Jest runner for pure renderer modules and adapter/component tests under `src`; no new testing framework is needed there. React DOM test utilities can cover basic component behavior without adding a DOM library; add a pinned, compatible testing helper only if tests need it. Test real CodeMirror event ordering manually/in an integration harness because jsdom does not faithfully implement editor geometry.

Electron code lies outside CRA's test scope. Add a small separate Node test target for the storage repository, compiled to an isolated temporary output directory with an explicit test tsconfig; use Node's built-in test runner and injected Electron/storage interfaces. Keep test artifacts outside `build` so electron-builder cannot ship them. Mock native menu/lifecycle APIs for integration tests; packaged macOS testing remains required.

No new runtime dependency is inherently required: use the existing Markdown parser, built-in filesystem APIs, deterministic tokenization, and a small documented English syllable heuristic with exception fixtures. Syllable estimation is the main accuracy risk. Before B, compare a curated fixture corpus against a lightweight maintained syllable library; if materially better, propose a pinned pure-JavaScript dependency after checking license, browser/CRA compatibility, types, bundle cost, and CommonJS/ESM constraints. Avoid native NLP modules, dictionary downloads, network services, or dependency upgrades. Treat heuristic results as estimates and record known limitations.

Required implementation checks: `npm run tsc -- --noEmit`, `npm exec -- tsc -p electron --noEmit`, `CI=true npm test -- --watchAll=false` once tests exist, the new main-process test target, `npm run lint`, and `npm run electron:build`. Record pre-existing failures separately; do not rewrite unrelated files to make them disappear. Do not use `--passWithNoTests` as feature acceptance.

## Regressions and security

- Confirm typing/IME, paste, undo/redo, formatting/search, selection preservation, synchronized scrolling, paginated preview, metadata, browser-only mode, multi-window independence, and save/cancel/close flows remain intact.
- Do not attach statistics to `Doc` or modify reducer actions merely to record cursor movement. Never reserialize Markdown to compute statistics; verify opened/saved fixture bytes are unchanged absent edits.
- Parser analysis must not execute raw HTML, rewrite image sources, access files/links, run Pandoc, or inject HTML. Display values through React text nodes. Treat Markdown and persisted JSON as untrusted input; bound stored entries, accept only valid path strings, and never execute paths as commands.
- Keep nodeIntegration off and context isolation/sandbox on. No new renderer filesystem API or IPC surface is required. Existing IPC trust concerns (`openLink`, renderer-supplied file paths) are pre-existing and should not be widened by this feature.
- Absolute recent paths reveal filenames and locations. Keep storage local, use restrictive file permissions where supported, avoid document-content logging, and ensure Clear removes both application and native history. Do not silently delete missing/unmounted-volume entries at startup; handle failed reopening gracefully and give an explicit removal/clear path.
- Resolve paths for stable comparisons without unnecessarily collapsing case or symlinks; macOS volumes may be case-sensitive. Do not migrate userData or change app identity as a persistence fix.

## macOS ARM64 packaging and acceptance

Existing configuration explicitly targets ARM64 and x64 DMG/ZIP, despite `mac.defaultArch` being `universal`; explicit arch arrays do not request a universal artifact. Preserve existing targets and `appId: com.panwriter.app`, productName, and userData identity. No universal build is necessary for this feature.

On a macOS builder, install with `npm ci --legacy-peer-deps`, then run `npm run electron:build` and `npx --no-install electron-builder --mac dmg zip --arm64 --publish never`. Use installed builder 26.4.0 options, not configuration copied from newer major versions. Check packaged executable/helper architectures with `file`/`lipo`, installed app launch without Rosetta, and packaged preload paths. New dependencies should be pure JS; if a native dependency is introduced, rebuild it for Electron 39 ARM64 and inspect every native binary.

For public distribution, use Developer ID signing, hardened runtime, appropriate Electron JIT entitlements, notarization and stapling, with credentials supplied only through secure local/CI configuration. Inspect the actual builder output for skipped signing/notarization and validate with `codesign --verify --deep --strict`, `spctl --assess --type execute`, and `xcrun stapler validate`. Installed builder declarations support `mac.hardenedRuntime`, `entitlements`, `entitlementsInherit`, and `notarize`; [electron-builder v26 macOS documentation](https://www.electron.build/v26/docs/mac/) highlights ARM64 JIT entitlement requirements. An unsigned local package is only a development check. Signing/notarization cannot be validated on the present Linux workspace; the existing Linux CI cannot establish macOS acceptance.

Test from a normal installed `/Applications` app on Apple Silicon, using both a fresh profile and an existing profile with `recentFiles.json`:

1. Open Markdown via dialog, Finder association, drag/open-file, and Open Recent; open several documents rapidly. Verify order/deduplication and both app/native recents where supported.
2. Save a new document and Save As. Verify the new path appears immediately. Imported unsaved documents must stay unsaved; save the resulting Markdown and verify its saved path enters history.
3. Quit with Cmd+Q immediately after a successful open/save; relaunch the same app and verify persistence. Repeat after closing all windows, Dock activation, and OS restart. Exercise dirty-document Save, Cancel, and Don't Save without changing their semantics.
4. Clear with and without windows, quit/relaunch, and verify history remains empty. Test deleted files, unavailable external volumes, spaces/non-ASCII names, duplicate basenames, corrupt storage, and storage write failure.
5. Test real-time totals and selection scores in the installed ARM64 build, plus preview, Pandoc import/export (external Pandoc installed and found via existing `fix-path`), print/PDF, metadata, and keyboard shortcuts. No extra Pandoc requirement is introduced by statistics.

Completion requires these packaged macOS results in addition to automated tests. A passing Linux typecheck or a development Electron menu alone cannot establish the persistence fix.
