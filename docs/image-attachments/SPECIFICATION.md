# Image attachments for PanWriter

Status: Draft for review · 20 December 2026 · No application changes implemented

## Purpose

Make adding a photograph, diagram, or screenshot as easy as adding text, while
keeping notes as ordinary Markdown files. This proposal covers image attachments
only; a notebook sidebar, notebook search, tags, and backlinks are separate work.

**First release:** Insert Image, paste a clipboard image, and drop image files
into the editor. PanWriter copies the image into a nearby folder, inserts a
relative Markdown reference, and displays it in the existing preview.

Deliverables: [test cases](TEST_CASES.md) and [rough screen sketches](SKETCHES.html).
All limits and UI copy below are proposed product decisions, not existing behavior.

## Existing behavior and constraints

The current renderer already supports Markdown images. In
`src/renderPreview/convertMd.ts`, relative image sources are resolved against the
saved document's directory. Image insertion currently has no dedicated workflow
in `src/components/Editor/Editor.tsx`. The editor is CodeMirror 5 with Markdown
source on the left and a separate preview. Filesystem work belongs in Electron's
main process; the renderer is sandboxed with context isolation enabled.

`electron/pandoc/export.ts` sets the working directory to the source document's
directory for saved documents. This is a useful starting point for resolving
attachments, but successful image export must be verified for each target.

The first release keeps React, CodeMirror 5, existing menus, and the current
preview/export architecture. No editor migration or online image service is needed.

## User experience

### 1. Insert an image

Add **Format → Insert Image…** beside the existing formatting commands. Enable
it when the Markdown editor is active and editable. Do not assign a keyboard
shortcut until conflicts with existing application and platform shortcuts have
been checked.

The command opens the operating system's file chooser, allowing multiple PNG
and JPEG images. After selection, a small **Insert images** dialog shows the
filenames and editable **Image description** fields. Explain: “Used as alt text
for readers who cannot see the image.” Default descriptions are empty; do not
treat filenames as adequate alternative descriptions. Empty descriptions are
allowed. Primary action: **Insert**. Secondary action: **Cancel**.

After insertion, focus returns to the editor and the caret sits after the inserted
block. The preview displays the images if visible. In editor-only mode, keep that
mode and show a quiet “Image inserted — show preview” action. Do not automatically
change the user's layout.

### 2. Paste a screenshot

When the focused Markdown editor receives a clipboard image, import it and insert
`![](attachments/<generated-name>.png)`. The description can subsequently be edited
in Markdown. Avoid a dialog on each screenshot paste. If the clipboard provides
both an image and text/HTML representations, prefer the image; plain text paste
retains normal behavior when no image is present. Do not fetch image URLs from
clipboard HTML or download remote content automatically.

For the first release, support clipboard raster images exposed by Electron's
clipboard image API, encoding the resulting image as PNG. Image-file references
copied in Finder or Explorer are not promised to work as image paste; Insert Image
and file drop remain available. Scope interception to the Markdown editor, never
Find, metadata fields, dialogs, or other windows.

### 3. Drop image files

While dragging supported files over the Markdown editor, show a subtle border and
**Drop images to insert** overlay. On drop, insert at the pointer's document
position without deleting the current selection. For picker/paste insertion,
replace the primary selection. With multiple selections, insert once at the
primary selection and clear secondary selections in the same editor operation.

Preserve file order from the chooser/drop payload. Separate multiple images with
one blank line, adding surrounding newlines only when required to make the group
a standalone Markdown block. Insert at the exact source location; do not relocate
the block automatically if the user chooses a code block or other Markdown context.
The resulting preview follows ordinary Markdown semantics.

Reject a mixed file drop as a whole with **Choose only PNG or JPEG images**. Do
not partially import its valid items. Outside the editor, preserve existing file
opening and drag behavior; prevent accidental browser navigation inside the editor.

### 4. An unsaved note

Images need a stable home. Before copying anything, show:

> **Save this note before adding images**
> Images will be stored in an attachments folder beside your note.
> **Cancel**   **Save Note…**

On successful save, continue the pending operation automatically. For paste,
capture the image before opening Save so a clipboard change cannot replace it.
If saving is canceled or fails, create no attachments and insert no reference.
Saving itself may create a Markdown file; this is not rolled back if a subsequent
image import fails. Releasing a pending import must release its captured image data.

### 5. Failures and cancellation

Show actionable errors such as **Could not add image — the attachments folder
is not writable. Choose another note location and try again.** Keep the note's
text unchanged. Allow Escape and Cancel in dialogs; restore editor focus.

During an import, show **Adding images…** after 300 ms. A document change, Save As,
window close, or document replacement invalidates a pending import before text
insertion. Abort rather than insert at a stale location. Queue imports per window;
reject a second image import with “An image is already being added” while busy.

## Storage and Markdown contract

Example layout:

```text
Research/
  patagonia.md
  attachments/
    glacier-<unique-id>.jpg
    screenshot-<unique-id>.png
```

1. Copy imported files; never move, delete, or modify the original. PNG and JPEG
   file imports preserve bytes, orientation metadata, and resolution. Clipboard
   images become PNG. No resizing, compression controls, or metadata stripping in
   this release; imported photos can retain camera/location metadata.
2. Place files in `attachments/` directly beside the saved note, with no setting
   needed. Notes in one directory share this folder. Copy the note and its
   attachments together to move them manually; Markdown alone is not self-contained.
3. Generate names from a conservative ASCII filename stem plus a random unique ID.
   Use a generic `image` stem if needed. Names contain no spaces, Markdown
   punctuation, directory separators, or traversal components. Determine extensions
   from validated content (`.png` or `.jpg`), not the supplied filename alone.
4. Use exclusive file creation and retry on collision; never overwrite an existing
   attachment. Repeated insertion creates separate copies. Content deduplication
   and automatic attachment cleanup are deferred.
5. Write `![description](attachments/name.png)` using forward slashes on every OS.
   Escape descriptions for Markdown, collapse their newlines to spaces, and preserve
   their visible meaning. Do not generate absolute paths or base64 data URLs.
6. A successful insertion is one undoable editor transaction and marks the note
   dirty. Undo removes the reference but keeps the copied file; redo restores the
   same reference. Removing a reference never automatically deletes an attachment,
   which might be used by another note.
7. Validate the entire batch before committing any references. Stage writes, then
   commit all files before inserting Markdown. On failure, remove only newly created
   files belonging to this operation. Never remove a preexisting file or folder.
   If cleanup fails, report that unused attachments may remain. A process crash can
   leave orphaned files; no automatic cleanup is promised.
8. Proposed limits: 10 images per operation, 20 MiB per encoded image, 50 MiB per
   batch, and 40 megapixels per decoded image. Enforce dimensions before full decode
   where possible. Recheck encoded PNG size after converting clipboard data. Reject
   oversized input with the relevant limit and leave the note unchanged.

PNG and JPEG are the first-release formats. SVG, GIF, WebP, HEIC, PDF, remote
image capture, attachment browsing, resizing, image editing, and inline editor
thumbnails are deferred. Existing manually authored image references retain their
existing rendering behavior; these restrictions apply to the new import workflow.

## Save As and portability

Saving under a new name in the **same directory** needs no attachment changes.
Saving into a **different directory** must preserve newly supported relative
attachments:

* Before writing the destination Markdown, discover image references through a
  Markdown parser. Handle local paths under the source's `attachments/` directory;
  do not use a broad text replacement over the document.
* Copy only referenced files to the destination's `attachments/` directory. Preserve
  safe names if free; when occupied by another file, generate a new name and update
  only the affected image destinations in the destination document. Copy each source
  once even if referenced repeatedly. Leave the original note and files intact.
* Complete destination copies and the destination note write before switching the
  active document path. Failure leaves the active document and source intact and
  cleans up this operation's new copies. Never overwrite unrelated destination
  attachments. Preserve existing Save As behavior for an explicitly confirmed
  destination Markdown overwrite.
* Do not copy remote URLs or local references outside `attachments/`. When such
  relative references exist, warn **Some linked images are outside the attachments
  folder and may not work in the new location**, with **Cancel** and **Save Anyway**.
* Missing referenced attachments block this copy operation with the missing filename
  and an explanation. Users can cancel and repair the link in the original document.

No background relocation on ordinary Save, and no tracking of moves made outside
PanWriter. A future notebook feature may provide folder-wide attachment management.

## Preview, export, and accessibility

Preview images fit the content width while preserving aspect ratio, retain any
existing explicit sizing supported by the Markdown renderer, and never stretch a
small image merely to fill the page. Editor source remains visible and editable.
Do not add interactive image resizing in this release.

Use existing preview-to-PDF/print and Pandoc export paths. Release acceptance
requires PNG/JPEG preservation in PDF and DOCX, including documents with spaces
and non-ASCII directory names. Standalone HTML may retain relative references;
do not label it self-contained or change export packaging in this feature. Test
and document any format-specific limitation rather than promising every Pandoc
target embeds image data.

Dialogs must be keyboard accessible, use native focus order, return focus on
close, and provide labels for all description fields. Status messages use a polite
announcement once per operation. Drop is never the only insertion method. Support
light/dark themes, narrow windows, and UI zoom without clipped controls. Do not
introduce new warnings or controls in the normal writing surface except transient
import status and actionable errors.

## Implementation boundaries

| Area | Proposed change |
| --- | --- |
| Main menu | Insert Image command routed to the active editor/window |
| Editor | Capture cursor/selection/revision; paste/drop adapters; single replacement transaction |
| Renderer UI | Import confirmation, alt descriptions, unsaved-note prompt, status/error display |
| Main-process attachment service | Chooser/clipboard reads, validation, naming, safe batch writes, rollback |
| Preload and typed IPC | Narrow image-import operations with bounded inputs/results; no generic filesystem access |
| File saving | Save As attachment copy and transactional document switch |
| Preview/export | Verify relative resolution and sizing; make only fixes needed by acceptance cases |

The main process must authorize the sender and resolve the destination against
that window's saved document, rather than trusting an arbitrary renderer-supplied
directory. Establish an authoritative document-path record as part of this work;
the current save code notes that renderer-provided paths require attention.
Resolve file-drop sources through supported Electron APIs, not renderer filesystem
access. Reject paths escaping the attachment root, including symlink escapes;
create attachment files without following an existing destination symlink.

Only import decoded/validated PNG or JPEG content. Never execute or render imported
HTML/SVG as an attachment. Bound allocations and file reads, handle concurrent
windows with exclusive creation, and avoid logging image contents, clipboard data,
or private document paths unnecessarily.

Capture an immutable operation ID, source revision, insertion range, document
identity, and saved directory before asynchronous work. Confirm these still match
before committing the editor transaction; stale results are canceled and their
operation-owned files cleaned up. Document insertion and disk writes cannot form a
single crash-proof transaction; prefer orphaned files over broken references or
lost document edits.

## Release and sprint roadmap

### Planning assumptions

This is a proposed sequence, not a delivery commitment. Plan for one developer,
four approximately one-week implementation/validation sprints, a short discovery
phase, and contingency: **roughly five to six focused working weeks** overall.
Part-time work and access to platform testers will extend calendar time. Re-estimate
after discovery and after Save As is working; those checkpoints should replace the
initial estimate with evidence. No start date or version number has been assigned.

The week estimates assume a human developer. When Codex implements the changes,
use the sprint boundaries as milestones rather than fixed weekly timeboxes.
Estimate remaining work after the first validated milestone; faster code generation
does not eliminate native platform testing, review, or release verification.

Keep image work in the fork on focused feature branches. Integrate reviewed changes
into a feature integration branch until all first-release requirements are met.
Open small upstream PRs only when separately authorized. Internal checkpoints are
test builds, not promises of public release readiness. Platform owners and testers
must be named when scheduling; their availability is currently unconfirmed.

### Sprint plan

| Phase | User-visible result and engineering work | Acceptance evidence | Dependency / exit gate |
| --- | --- | --- | --- |
| Discovery — 2–3 working days | Prototype PNG/JPEG insertion in a saved note; verify CodeMirror undo, clipboard/drop access under the sandbox, and image resolution in preview and export. Confirm authoritative document-path handling and attachment-copy behavior on Save As. | Small disposable prototype, representative Mac/Windows/Linux clipboard/drop observations, documented export results, and revised estimates. | Approve formats, limits, shared attachments folder, alt-text flow, retained files on undo, and Save As policy. Resolve feasibility questions before production implementation. |
| Sprint 1 — reliable insertion | Deliver Format → Insert Image, descriptions, safe file naming, validated batch copies, scoped IPC, cancellation, one undo transaction, and dirty-state behavior for saved notes. Include revision/identity protection from the beginning. | IMG-01–05, 12–13, 16–20, 27–31, 33–34 as applicable to picker/file import. Review rollback and fault-injection results. | Discovery decisions settled. A canceled or failed import leaves source text and originals intact. Do not postpone safe writes or sender validation to the final sprint. |
| Sprint 2 — portable documents | Deliver unsaved-note Save continuation, Save As copying, collision-aware reference rewriting, external-link warning, and missing-image handling. Exercise preview and export early. | IMG-14–15 using picker input; IMG-21–26; initial IMG-37–39. Verify copied notes open independently of the original directory. | Sprint 1 attachment service and document identity record. Demonstrate successful Save As and rollback on destination failure before broad capture testing. |
| Sprint 3 — quick capture | Add screenshot paste, file drop, insertion-point behavior, drop overlay, delayed status, and editor-only confirmation. Complete clipboard limits and stale-operation handling for every capture route. | IMG-06–11, clipboard portions of 14–15, 28–32, and 34. Run these flows in packaged builds on all three desktop platforms. | Sprint 2 establishes stable attachment ownership and save behavior. All three import routes must share validation and storage rules. |
| Sprint 4 — release candidate | Finish accessibility, themes/zoom, performance, source-editing regression, statistics compatibility, documentation, and full PDF/DOCX/HTML export validation. Produce platform test installers. | All IMG-01–43 recorded with results; existing repository checks pass; native platform reports and known limitations reviewed. | Sprints 1–3 complete. No unresolved data-loss, broken generated link, privilege-boundary, or core insertion defect. |

Test IDs repeated across sprints intentionally cover incremental implementation;
the full case must pass at release-candidate validation. Each sprint includes tests,
review, and documentation for its changes. Sprint 4 is cross-platform verification
and stabilization, not the first time testing begins. Reserve contingency for bugs
and retesting; do not fill it with deferred features.

### Release checkpoints

| Checkpoint | Audience / distribution | Required behavior | Promotion decision |
| --- | --- | --- | --- |
| R0 — insertion demo | Local development only, after Sprint 1 | Import images into saved notes with safe writes and undo. Save As/capture scope may still be incomplete. | Developer reviews core architecture and failure behavior; proceed to portability work. Not for valuable notes. |
| R1 — internal alpha | Opt-in testers using copies of notes, after Sprint 2 | Picker insertion, unsaved notes, Save As, and attachment relocation work. Capture shortcuts remain incomplete. | Review native file/Save As results and early exports; fix portability defects before widening testing. |
| R2 — feature-complete beta | Fork prerelease, after Sprint 3 and its platform checks | Picker, screenshot paste, drop, portable attachments, and cancellation all work. Remaining work is validation and fixes. | User explicitly authorizes publishing the prerelease. Supply exact commit, supported platforms, test checklist, and limitations. |
| R3 — first stable image release | Fork release, after Sprint 4 and contingency if needed | Full specification and all acceptance gates satisfied. | User reviews results and authorizes publication. Upstream submission is a separate decision. |

For every distributed build, record the exact source commit and included features.
Use the signed/notarized macOS workflow only after the reviewed feature is present
on its authorized source branch; its current configuration builds `master` only.
Do not expose release signing secrets to unreviewed feature-branch workflows.
Label Windows/Linux artifacts according to the checks actually performed rather
than implying Apple signing applies to those platforms.

### Scope control and fallback decisions

The first stable release includes all three capture routes, Save As portability,
and the storage/error behavior in this specification. A basic picker can be
demonstrated early, but it does not qualify as this full feature release.

Save As reference handling, platform clipboard differences, and export compatibility
are the main schedule risks. If one blocks progress, hold a checkpoint review and
revise the specification and tests together. For example, a separate picker-only
release could be proposed, but it would still require safe writes, undo, unsaved-note
handling, portable Save As, and its applicable platform/export checks. Do not defer
those protections merely to meet a sprint date.

Potential follow-up releases, to be estimated separately:

* **Attachment convenience:** reveal an image in Finder/Explorer, edit descriptions
  through a dialog, and add configurable placement after real usage feedback.
* **Additional formats:** evaluate WebP/HEIC/GIF and export compatibility individually.
* **Richer editing:** inline editor thumbnails, resizing, and image editing only
  after an editor feasibility review.
* **Notebook integration:** attachment browsing and assisted moves when a folder-based
  notebook exists. Automatic orphan deletion needs its own cross-note reference and
  recovery design.

None of these follow-ups is included in the five-to-six-week planning allowance.

### Definition of done and stable release gate

Pass IMG-01–43 and the existing unit, TypeScript, lint, builder-configuration,
production-build, and packaged launch checks. Record actual results in TEST_CASES.md;
currently every case is pending. Perform native macOS and Windows testing and Linux
clipboard/drop and file validation, with all applicable N cases covered. A signed
macOS artifact alone does not demonstrate these image interactions work.

The release reviewer must see evidence that originals are preserved, failed imports
do not alter text, undo works, Save As keeps attachments usable, and exported PDF
and DOCX include images. Record accepted cosmetic issues and documented HTML export
limitations separately. Do not waive missing core behaviors through a known-issues
note. If a stable release exposes a serious attachment defect, pause promotion and
keep the prior release available; do not delete users' attachment folders or modify
their notes as a rollback action.
