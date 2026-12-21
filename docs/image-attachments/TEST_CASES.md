# Image attachments: acceptance and regression tests

Draft · 20 December 2026 · Test plan only; these cases have not been executed.

Contract: [specification](SPECIFICATION.md). **A** = automated unit/integration,
**N** = native manual test. Run N cases on macOS, Windows 11, and a supported Linux
desktop unless explicitly platform-specific. Record OS, architecture, commit,
packaged/development build, result, and evidence for each platform run.

## Fixtures and setup

Use temporary directories containing spaces, accented letters, and non-Latin
characters. Prepare a saved note with text before/after a caret, another with a
selection, and an unsaved note. Include a PNG screenshot with transparency, JPEG
with orientation metadata, a small valid image, corrupt images, a text file renamed
`.png`, and a folder pretending to be an image. Build generated limit fixtures at
the specified boundaries; do not commit large binaries or personal photos.

Preserve originals and record content hashes. Use injected filesystem faults for
partial writes, permission failures, collisions, and rollback; real OS permissions
alone may not fail under a privileged test process. Install Pandoc for export cases
and record its version. Export smoke tests need an appropriate PDF engine when
using a Pandoc PDF route; test the app's native print/PDF route separately.

## Core flows

| ID | Level | Action | Expected result |
| --- | --- | --- | --- |
| IMG-01 | A+N | Insert one PNG into a saved note; enter a description | One copied attachment; correct relative reference; original hash unchanged; preview shows image and alt text is preserved |
| IMG-02 | A+N | Insert JPEG with orientation metadata | Imported bytes unchanged; preview orientation correct; no forced re-encoding |
| IMG-03 | A+N | Cancel chooser, then separately cancel confirmation | No text change, dirty-state change, or new attachment; focus restored |
| IMG-04 | A+N | Select three images; edit descriptions; Insert | Preserved order; one blank line between images; one editor undo transaction |
| IMG-05 | A+N | Insert at primary selection with secondary selections | Primary text replaced once; secondary selections cleared; no duplicate imports |
| IMG-06 | N | Paste an OS screenshot into the editor | A PNG is saved and one reference inserted without an alt-text dialog |
| IMG-07 | A+N | Paste clipboard with image plus HTML/text | Image imported once; no HTML fetch or duplicate text insertion |
| IMG-08 | A+N | Paste ordinary text; paste in Find and metadata fields | Existing behavior preserved; no attachment creation |
| IMG-09 | A+N | Drag two images over editor and drop between words | Overlay appears; insertion uses drop position and standalone block spacing; current selection is not deleted |
| IMG-10 | N | Drag files outside editor; cancel a drag; drop text | Existing non-editor behavior preserved; overlay clears; ordinary editor text drop remains usable |
| IMG-11 | A+N | Insert while editor-only mode is active | Mode stays editor-only; source inserted; show-preview action reveals normal preview |
| IMG-12 | A+N | Undo and redo an image insertion | Undo restores prior text/dirty semantics; attachment stays; redo uses same path; no duplicate file |
| IMG-13 | A+N | Insert inside fenced code, a list, and inline Markdown | Exact chosen source range used; text valid as inserted; preview follows Markdown context without moving the insertion |

## Saving and filesystem behavior

| ID | Level | Action | Expected result |
| --- | --- | --- | --- |
| IMG-14 | A+N | Import into unsaved note; save when prompted | Saved note becomes attachment base; pending import resumes exactly once |
| IMG-15 | A+N | Cancel/fail initial Save; change clipboard while Save dialog is open | No attachments on cancel/failure; successful continuation uses originally captured image |
| IMG-16 | A | Force existing filename collision; import same image twice | No overwrite; independent unique names; existing files unchanged |
| IMG-17 | A+N | Import from source path with spaces/Unicode; enter `[]()\\` and Unicode in description | Portable safe destination name; escaped Markdown preserves visible description; preview resolves correctly |
| IMG-18 | A | Fail validation of one image in a batch, then fail a later staged write | No references inserted; no partial committed batch; only operation-owned files rolled back |
| IMG-19 | A+N | Make attachments directory unwritable; make `attachments` a regular file | Actionable error; note and originals unchanged |
| IMG-20 | A | Force rollback deletion failure | Note unchanged; unused-file warning shown; preexisting files untouched |
| IMG-21 | A+N | Save As within same directory | References unchanged; no attachment copies; normal save behavior retained |
| IMG-22 | A+N | Save As to another directory with repeated image references | Referenced attachments copied once; references resolve there; original note/files unchanged |
| IMG-23 | A | Save As where attachment names already exist | Unrelated destination files preserved; unique replacements generated; only relevant image destinations rewritten |
| IMG-24 | A+N | Save As with links outside attachments and remote images | External relative-link warning; Cancel preserves source; Save Anyway behaves as described; no remote fetch |
| IMG-25 | A | Save As with missing managed image or injected copy/note-write failure | Clear error; active path/source unchanged; newly created attachment copies cleaned up |
| IMG-26 | A+N | Copy note and attachments folder elsewhere; reopen; restart app | Images resolve without old absolute paths or a private database |
| IMG-27 | A | Two windows import simultaneously into shared attachments folder | Unique files; no cross-window insertion or overwrite |
| IMG-28 | A+N | Edit/switch document, Save As, or close window during delayed import | Stale operation canceled; no insertion in wrong location/document; owned files cleaned up where possible |
| IMG-29 | A+N | Start a second image import while the first is busy | Busy message; no overlapping import; first operation remains correct |

## Validation, limits, and privilege boundaries

| ID | Level | Action | Expected result |
| --- | --- | --- | --- |
| IMG-30 | A+N | Import PNG/JPEG; try SVG/GIF/WebP/HEIC, corrupt file, renamed text, directory, mixed drop | Only validated PNG/JPEG accepted; entire invalid batch rejected; useful error |
| IMG-31 | A | Test 10/11 images, exact/over 20 MiB each, exact/over 50 MiB total, exact/over 40 megapixels | Inclusive boundaries accepted when otherwise valid; excess rejected before commit; no unbounded decode |
| IMG-32 | A | Clipboard PNG conversion exceeds encoded size limit | Rejected with size explanation; no text/files committed |
| IMG-33 | A | Send forged import IPC from unauthorized sender; forged destination/traversal; symlink escape | Rejected in main process; no reads/writes beyond authorized source and destination; no generic filesystem endpoint |
| IMG-34 | A | Supply markup/script-like description, filename, clipboard HTML | Description escaped as text; safe name; no executable markup or network fetch introduced by importer |

## UI, export, and regression

| ID | Level | Action | Expected result |
| --- | --- | --- | --- |
| IMG-35 | A+N | Keyboard-only chooser/confirmation flow, Escape, screen reader | Labels/order/actions usable; focus restored; status announced once |
| IMG-36 | N | Light/dark, narrow window, 200% zoom, editor/split/preview modes | No clipped controls or text; overlay scoped to editor; images fit preview without distortion or needless upscaling |
| IMG-37 | N | Print/save native PDF with PNG transparency and oriented JPEG | Images visible, correctly oriented and placed across page boundaries |
| IMG-38 | A+N | Export DOCX and supported Pandoc PDF route from Unicode/spaced directory | Images included; document opens; no dependency on original image source paths |
| IMG-39 | A+N | Export ordinary HTML with relative images | Existing export behavior retained; limitations documented; no false claim that output is self-contained |
| IMG-40 | A+N | Type, paste, undo/redo, Find, formatting, save/reopen after imports | No source loss, duplicate edits, cursor jumps, broken shortcuts, or unrelated dirty-state changes |
| IMG-41 | A+N | Select image syntax and description; check document statistics/readability | Images remain excluded according to existing statistics contract; surrounding prose and selections still correct |
| IMG-42 | A+N | Load a long note; insert several near-limit images | Editor remains usable; delayed status appears; image decoding/copying does not block the UI; capture timings for review |
| IMG-43 | N | Open an existing note with manually authored remote/SVG/GIF image references | Existing preview behavior preserved; importer restrictions do not retroactively strip source |

## Completion record

All cases are pending. Use the table below for actual results, with a separate row
per case/platform combination. Report skipped cases and their reasons explicitly.

| Case | OS / architecture | Commit / build | Result | Evidence or defect |
| --- | --- | --- | --- | --- |
| Pending | — | — | Not run | Specification only |

Run the existing repository checks after implementation: unit/component tests,
renderer/Electron type checks and lint, builder configuration tests, production
build, and appropriate packaged launch checks. These tests supplement the native
interaction cases; they do not replace them.
