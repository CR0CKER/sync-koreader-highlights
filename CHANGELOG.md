# Changelog

All notable changes to this project will be documented here. The format
is loosely based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.1] – 2026-12-27

### Changed

- After **Sync now**, the sync panel asks about reading-status conflicts in
  the same way as the corner card: click the status that is right.

### Fixed

- The sync panel no longer falls back to a serif font with Logseq's default
  theme.

## [0.3.0] – 2026-12-27

### Added

- When an automatic sync finds a book whose reading status differs, a small
  card in the bottom-right corner of Logseq asks which one to use. Until now
  a notice told you to open the sync panel. The card doesn't take the
  cursor, and once closed it returns only for something new.

### Changed

- The README and the **Remember Koreader directory** setting said that
  installed plugins can't remember the folder. In Logseq OG they can, and
  automatic syncs work there after your first click.

### Fixed

- **Auto-sync interval** works after a Logseq restart. Unless the launch sync
  was on too, every interval sync failed silently until you clicked
  **Sync now**. Now your first click or key press in Logseq is enough.
- Double quotes and backslashes in KOReader's titles, highlights, notes,
  chapters and tags no longer show up in Logseq with an extra backslash
  (`\"`), and paragraph breaks no longer leave one behind. A book with quotes
  in its title now finds its existing page, so its reading status syncs too.
  Highlights already in Logseq are corrected the next time that book's
  highlights change in KOReader.

## [0.2.0] – 2026-12-26

### Added

- **Reading status sync** for the Reading List plugin. Setting a book to
  Reading, On hold or Finished in KOReader updates `status::` on its page,
  if the page already has one. Books without highlights are included. The
  sync keeps KOReader's last status in a new `koreader-status::` property,
  so a status you set by hand stays until KOReader's changes.
- Setting **When reading status differs**: ask in the sync panel (default),
  use KOReader's status, or keep Logseq's. It applies when both sides
  changed, or when they disagree the first time a book is synced.
- Setting **Sync reading status** to turn this off (on by default). On Hold
  needs Reading List 0.6.0 or later; older versions hide the book.

### Changed

- `docs/live-testing.md` compares a new build with the latest release
  instead of a fixed v0.1.8.

## [0.1.9] – 2026-10-25

### Fixed

- **A book no longer gets a second page when its title differs from your
  page's only in punctuation** (#45). KOReader's
  `Good Strategy/Bad Strategy` now lands on an existing
  `Good Strategy, Bad Strategy` page, for example one from the
  reading-list plugin, instead of a new page beside it. Case and the
  punctuation between title parts (`/ , : ; – —`) are ignored. The
  existing page is used only when it's the single match, isn't a journal
  and no other synced book uses it. Second pages made by earlier versions
  stay until merged by hand (see the README).

### Added

- `scripts/live-sync.mjs` and [docs/live-testing.md](docs/live-testing.md):
  sync a build in a throwaway Logseq OG on made-up test data
  (`scripts/live-fixture/`), to compare a new build with the last release
  before shipping it.
- The README says how a book is matched to an existing page and how to
  merge a second page left by an earlier version.

### Changed

- The plugin is now built with Vite 8, which bundles with Rolldown and
  minifies with Oxc and Lightning CSS instead of esbuild. The bundle is
  about 3% smaller (180 → 175 kB); the panel's CSS is also minified now.
  `vite.config.ts` drops its `minify: 'esbuild'` setting, which Vite 8
  no longer supports without installing esbuild separately.
- Type-checking now uses TypeScript 7. `tsconfig.json` moves off the
  two options TypeScript 6 deprecated: module resolution is `Bundler`
  (what Vite actually does) instead of `Node`, and `esModuleInterop` is
  on. `tsc` only type-checks here, so the shipped plugin is unchanged.
- Unit tests run on Vitest 5.
- date-fns 4.4.0 and idb-keyval 6.3.0. CI's checkout, setup-node and
  upload-artifact actions move to v7.
- `@types/node` follows the Node 22 that CI runs; Dependabot no longer
  proposes its major versions.

### Security

- Dev toolchain updated for four advisories: vite to 7.3.7 (three in
  its editor launcher, Windows only) and vitest and `@vitest/mocker` to
  4.1.12. None of them reach the shipped plugin. Two new DOMPurify
  advisories inside `@logseq/libs` are accepted as unreachable, per
  ADR 0001: both need a DOMPurify hook or parser option that nothing
  here sets.

## [0.1.8] – 2026-10-06

### Fixed

- **Highlights made in PDFs no longer sync as `> Bookmarked`** (#24).
  KOReader stores a PDF highlight's range as page coordinates
  (`{ page, x, y, … }`) rather than an EPUB text position, and the
  check that tells highlights from ribbon bookmarks only recognised the
  text form, so every PDF highlight lost its text. Both forms are now
  recognised, along with the highlight style KOReader itself uses to
  tell them apart. PDF highlight ids are now built from the page
  coordinates instead of `[object Object]`, so the next sync rebuilds
  books that were affected and their pages repair themselves. EPUB
  highlight ids are unchanged.

### Security

- Dev and build toolchain updated for five advisories: vitest and
  `@vitest/mocker` to 4.1.11, postcss to 8.5.29 and its nanoid to 3.3.20.
  None of them reach the shipped plugin, which `vite build` produces
  unchanged. The DOMPurify advisories inside `@logseq/libs` stay accepted
  as unreachable, per ADR 0001.

## [0.1.7] – 2026-07-20

### Fixed

- **Collision-disambiguated book-page names no longer mangle the author.**
  When two books shared a title, the fallback page name stringified the raw
  author *array* (a comma-joined blob) instead of the clean author string —
  `resolvePageName` was being passed a `string[]` where a `string` was
  expected. A title clash now yields `Title — Author` as intended.
- Restored type-checking, which had silently regressed: `tsc --noEmit` was
  failing with 8 errors and was never run in CI (only `vite build`, which
  strips types unchecked). Fixed the `date-fns/format` import (named
  `formatDate`) and typed the `logseq.settings` locals. Runtime-neutral, but
  it unblocked catching the page-name bug above.

### Added

- **Unit tests.** A Vitest suite (32 tests) over the pure parse/render layer
  (`src/sidecar.ts`, `src/render.ts`): sidecar shapes (modern annotations,
  legacy bookmarks, ribbon page-bookmarks, stubs, multi-author/keyword
  separators), datetime parsing, page-name sanitising/collision handling,
  and highlight/note/bookmark rendering. `npm test`; gated as its own CI job.
- `npm run typecheck` + a Type-check CI step so type errors fail the build.
- CI security gates (`.github/workflows/security.yml`): **semgrep** SAST and
  **gitleaks** (full history + tree), both in digest-pinned containers; all
  GitHub Actions SHA-pinned; a 7-day Dependabot `cooldown`.
- Monthly `logseq-libs-watch` workflow: opens a tracking issue when
  `@logseq/libs` publishes a stable release past the pinned version (the
  re-rating trigger from ADR 0001).
- README status-badge row (CI / license / release) and a `Last updated`
  stamp.

### Changed

- Documented that a **custom** highlight-block or heading template renders
  verbatim (no HTML/markdown escaping) so the user owns escaping — in the
  code, the two settings descriptions, and the README. Default templates are
  unaffected (they use Logseq's escaped structured-properties API).
- README now warns prominently that highlights under the
  `Highlights synced from …` block are rebuilt on every change-bearing sync
  and must not be edited in place — put your own notes outside that block.
- Dev/build toolchain bumped (`vite` 5 → 7, `vitest` 2 → 4), clearing 5
  dev-only advisories. The shipped `dist/` bundle is unchanged.

### Security

- The remaining `dompurify`/`lodash-es` advisories are vendored inside
  `@logseq/libs@0.0.17`; they are unreachable from this plugin and their
  only fix is the `@logseq/libs@0.3.4` **pre-release** major, deliberately
  not taken. Documented and tracked in
  [`docs/adr/0001-dependency-vulnerability-posture.md`](docs/adr/0001-dependency-vulnerability-posture.md);
  the monthly watch above surfaces a real fix when one lands.

## [0.1.6] – 2026-06-09

### Fixed

- **The plugin is now tied to a single graph and no longer writes
  book/highlight pages into whatever graph happens to be open.**
  Logseq stores plugin settings (and runs sync writes) against the
  active graph, so opening a different graph and syncing — or letting
  an automatic/launch sync fire there — used to scatter KOReader pages
  across unrelated graphs. The plugin now binds to one graph on the
  first sync and refuses to write to any other.

### Added

- **Graph binding.** The panel shows a "Graph:" row with the bound
  graph and a **Bind / Re-bind to this graph** button. The first
  "Sync now" auto-binds the open graph; opening any other graph
  disables "Sync now" and shows a warning. Background (interval) and
  launch syncs silently skip when the open graph isn't the bound one.
  Re-binding to a different graph resets tracked sync state (pages in
  the previous graph are left untouched for manual cleanup).
- New command-palette entry **"Sync Koreader Highlights: unbind
  graph"** to clear the binding; the next sync re-binds to the open
  graph.

## [0.1.5] – 2026-05-24

### Fixed

- **"Sync now" now re-grants directory permission after a Logseq
  restart.** Chromium drops File System Access permissions across
  sessions even when the directory handle itself is persisted, so
  clicking Sync after relaunching Logseq used to fail with an
  opaque error. The Sync button now invokes
  `requestPermission({mode:'read'})` from the click handler,
  triggering Chromium's one-tap re-grant prompt. Denials surface a
  clear in-panel log line and a warning toast instead of a stack
  trace.

## [0.1.4] – 2026-05-21

### Documentation

- README refreshed for the v0.1.3 in-plugin panel: a new
  "How it works" section walks through the toolbar → panel →
  picker → sync flow in plain steps, the stale "currently works
  on Linux only" warning is removed, the "Status" section
  reflects the live marketplace listing, and the loading
  instructions now lead with the marketplace install.
- Added macOS to the list of explicitly-tested platforms.

(No source changes from 0.1.3.)

## [0.1.3] – 2026-05-21

### Fixed

- **Root cause of the picker + theming failures in packaged
  installs: missing `"effect": true` in `package.json`.** Without
  that flag Logseq loaded the plugin into a cross-origin iframe
  sandbox, which (a) blocked `showDirectoryPicker` by Permissions
  Policy, (b) stripped user activation from toolbar clicks dispatched
  through Logseq's command bridge, and (c) made the parent's
  `--ls-*` CSS variables unreadable from inside the plugin. With
  `effect: true` Logseq picks the shadow-DOM sandbox, the plugin
  runs same-origin to the host, and all three issues disappear.
  v0.1.1 (realm walk) and v0.1.2 (`<input>` fallback) each chased
  symptoms of the cross-origin restriction without the underlying
  fix; both code paths remain as safety nets but are no longer the
  primary picker route.
- Directory picker now opens reliably on Linux, macOS, and Windows
  packaged installs. The toolbar icon opens a themed sync panel
  rendered inside the plugin (mirroring the `logseq-reading-list`
  plugin's modal); the user clicks a `<button>` inside that panel
  to choose a directory.
- Panel styling honours the active Logseq theme via the same
  parent-CSS-variable read used by the Reading List plugin — Awesome
  Styler accent and background overrides now apply correctly.

### Changed

- Toolbar icon opens a sync panel instead of triggering a sync
  directly. The panel shows the currently-selected directory,
  last-sync timestamp, a live sync-progress log, a "Choose KOReader
  directory…" button, a "Sync now" button, and a link to the
  standard Logseq plugin-settings dialog (which still hosts the
  Mustache template and auto-sync knobs).
- The "Sync Koreader Highlights: sync now" command-palette entry is
  replaced with "Sync Koreader Highlights: open panel". The four
  reset/forget commands are unchanged.
- Settings copy clarified: "Remember Koreader directory", auto-sync
  on launch, and the auto-sync interval are all effectively
  same-origin-only (dev-mode unpacked installs). On packaged
  installs the directory must be re-selected from the panel each
  session — `File` blobs from the `<input>` fallback don't survive
  a Logseq restart.

### Removed

- React and react-dom runtime dependencies (the iframe UI is now
  vanilla DOM). Also removed `@types/react`, `@types/react-dom`,
  `@vitejs/plugin-react` devDeps and the React plugin entry in
  `vite.config.ts`.

## [0.1.2] – 2026-05-21

### Fixed

- Directory picker on macOS / Windows marketplace installs. The 0.1.1
  fix (resolve `showDirectoryPicker` across realms) was insufficient:
  Chromium blocks the File System Access API from cross-origin
  iframes regardless of which realm exposes the function, throwing
  `SecurityError: Cross origin sub frames aren't allowed to show a
  file picker`. Logseq's marketplace install runs plugins in a cross-
  origin iframe (dev-mode install does not, which is why the previous
  release worked when loaded as an unpacked plugin). The plugin now
  detects the cross-origin case upfront and falls back to a
  `<input type="file" webkitdirectory>` picker, which is gated only by
  a user click and not by Permissions Policy. The returned `FileList`
  is wrapped in a minimal `FileSystemDirectoryHandle`-shaped adapter
  so the sidecar walker is unchanged.

### Known limitations

- On platforms using the `<input>` fallback (macOS / Windows
  marketplace installs at time of release), "Remember Koreader
  directory" cannot persist across Logseq restarts — `File` blobs
  don't survive a reload. The plugin will prompt for the directory on
  every sync and surfaces a one-time toast explaining this.

## [0.1.1] – 2026-05-21

### Fixed

- Directory picker now appears on macOS (and Windows) Logseq builds.
  `window.showDirectoryPicker` is gated by Permissions Policy inside
  the plugin iframe and is disabled by default on those platforms;
  the plugin now walks `window → parent → top` and calls the API in
  the first realm that exposes it. When no realm exposes it the user
  gets an explicit error toast instead of silent failure, and
  per-realm availability is logged to the console for diagnosis.
- Picker failures other than user-cancellation now surface a toast
  naming the underlying error instead of being swallowed.

### Changed

- Book-page header template setting now ships with a visible default
  that mirrors the structured page-level properties, so users can see
  and edit a real starting point. The rendered template is always
  parsed line-by-line as `key:: value` pairs and written through
  Logseq's structured `createPage` properties API — the same safe
  path is used whether the default is kept or the user customises.
  Customising the template adjusts the page-level properties
  themselves, not a separate inline block.
- Schema defaults for the three template settings are backfilled on
  plugin load, so the textareas show an editable starting point even
  for users upgrading from a version where the default was empty.
- KOReader ribbon page bookmarks render as `Bookmarked` for clarity.
- Merging into an existing book page no longer duplicates block-level
  properties.

### Documentation

- README now includes screenshots of a book page, a journal day, and
  the `KOReader` index page.

## [0.1.0] – 2026-05-06

Initial public release.

### Added

- One-Logseq-page-per-book sync from KOReader sidecar files.
- Page-level properties: `title`, `author` (each as `[[wikilink]]`),
  `series`, `tags` (multi-value), `summary` (HTML stripped, entities
  decoded). Properties are written via Logseq's structured
  `createPage(name, properties, opts)` API for safe escaping.
- Three KOReader item shapes supported: highlights, standalone
  notes, page bookmarks. Distinguished by which sidecar fields are
  populated and rendered with appropriate body text.
- Highlight blocks carry structured properties (`date`,
  `date-updated`, `chapter`, `page`). The `date` value is a
  `[[<journal-day>]]` page-link so Logseq's native Linked References
  panel surfaces every highlight on its journal day automatically.
- Single `Highlights synced from [[KOReader]]` heading per book;
  rebuilt only when the underlying highlight set changes.
- Replace-on-change update model: highlights deleted on the device
  drop out of Logseq on the next sync.
- Existing pages preserved: page-level properties merge non-
  destructively; user content above and below the highlights block
  is left untouched.
- Single `KOReader` index page with a top-of-page sync receipt
  listing new books and per-book highlight counts.
- Toolbar icon triggers a sync directly; status appears as Logseq
  toasts.
- Persistent directory handle via IndexedDB; survives Logseq
  restarts.
- Auto-sync on Logseq launch and on a configurable interval (in
  minutes), best-effort against Chromium's File System Access
  permission rules.
- Mustache templates for the book-page header, highlights-section
  heading, and highlight block, exposed in plugin settings with
  defaults pre-filled.
- Command palette: `sync now`, `reset sync state`,
  `reset and delete all book pages`, `forget remembered directory`,
  `reset templates to defaults`.

### Tested

- KOReader 2025.04 on Android.
- Logseq 0.10.x on Linux (Asahi Fedora aarch64).

### Known limitations

- Auto-sync on launch may silently fail when Chromium refuses to
  re-grant File System Access permission outside a user-activation
  context. A subsequent click on the toolbar icon recovers.
- Edits made to blocks under the `Highlights synced from [[KOReader]]`
  heading are overwritten on the next change-bearing sync. Edits
  outside that block are preserved.
- Not yet published to the Logseq plugin marketplace.
