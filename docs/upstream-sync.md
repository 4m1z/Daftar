# Upstream notes sync

## 2026-12-03 — reviewed through `3bda306`

Reviewed local upstream `ce762a1..3bda306` oldest first by SHA.
Daftar started at `2902285`; the user approved inline execution in the current checkout.
Existing untracked `.opencode/` and `docs/superpowers/` files were preserved.

| Upstream | Daftar / decision |
| --- | --- |
| `17d0601` | Skipped: agent/environment LangSmith tracing; no agents in Daftar. |
| `eb5f241` | `479825f` — monthly/quarterly/yearly review templates, dated review titles, local-calendar period placeholders and Sunday weekly headings, and installation of missing predefined templates without overwriting existing edits. |
| `80dfa6e` | Skipped by explicit user choice: notebook statistics needs `NoteEditWindow` and `StatisticsEpoch`, outside the requested Notebook/Note-only schema scope. Daily statistics/plans/carry/review snapshots and agent changes are also excluded. |
| `3bda306` | `f9b4fd9` — automatic RTL notebook/note titles and snippets, per-line editor direction and bidi isolates, preview block direction, logical spacing/borders, and the existing Vazirmatn font fallback. |

### Adaptation decisions

- `eb5f241`'s AI review generation, measurement rollups, daily panels and repository machinery are excluded.
  Review templates remain ordinary notebook notes. Native Date operations preserve the upstream local-calendar
  semantics without adding date-fns; ordinary `{{date}}` fields retain UTC semantics.
- Preserved single-user model functions, static routes, stable workspace, template navigation/deletion guards,
  Daftar title, seed and database ignores. No schema changes or migrations.
- Declared the already-resolved `@lezer/common` package directly for its new editor import.
  Bun also added its lockfile `configVersion` field; package resolutions did not change.

### Verification

- Before each adapted commit: full `bun run test`, `bun run typecheck`, and `git diff --check` passed.
- Final implementation: **24 test files / 176 tests**, typecheck and production build passed.
- New regressions failed before implementation: calendar/title expansion and missing-template installation
  (6 failures), automatic editor/preview direction (2 failures). The SQLite installation test also verifies
  idempotence and preservation of existing template edits.
- Chromium against disposable SQLite on a loopback-only production server: quarterly template creation and
  dated title; Persian notebook/note titles; mixed Persian/English editor and preview; LTR code/URLs;
  logical quote border; mixed nested lists/tables; explicit raw HTML direction; save/reload;
  desktop, 375px mobile and landscape without page overflow. Desktop/mobile screenshots inspected.
- Browser console reported no errors or warnings during those checks. Build still reports large chunks.
- A follow-up browser assertion verified LTR bidi isolates for editor code, URLs and task markers.
  Its initial selector used `.cm-isolate`; inspecting CodeMirror showed `.cm-iso`, and the corrected
  assertion passed. No implementation change was needed.
- Fresh read-only review found one portability issue in the new test fixture: a hardcoded harness
  temporary directory. Reproduced `ENOENT` with an empty `/tmp` in a Bubblewrap sandbox, then fixed
  it in `eed9f7b` using the runtime temporary directory. The same sandbox check passed afterward,
  followed by all 176 tests and typecheck. No remaining review findings.
- Server logged the previously recorded SSR lazy-module preload warning.

Firefox, WebKit and deployment were not exercised. Production data was not touched.

## 2026-11-29 — reviewed through `ce762a1`

Reviewed `d62967f..ce762a1` oldest first, using committed upstream diffs.
Daftar started at `25bca31`; the user chose execution in the current checkout on main.
Existing untracked `.opencode/` and `docs/superpowers/` and upstream local edits were preserved.
The local, gitignored `AGENTS.md` checkpoint is now `ce762a1`.

| Upstream | Daftar / decision |
| --- | --- |
| `c699b9b` | `06f46d1` — captures open Write with one-shot body focus. |
| `64fbc34` | `62b971a` — persisted view/split preferences and responsive split fallback. |
| `460e771` | `a11ab0c` — consistent editor/preview spacing. Blog-shell offsets absent locally. |
| `2da164c` | `7d361ac` — compact toolbar and secondary options/drawing insertion. |
| `5916b74` | `e7f9e37` — Mod-K recent-note switcher and document find, including Vim. Daily destination excluded. |
| `1038a1c` | `dabf970` — truthful save state and idempotent creation retries; `aaa2d61` fixes retry/navigation race found in review. |
| `a382dd0` | Skipped: daily writing/AI tools and their production fixtures. |
| `734025f` | `fa5a511` — last-note resume and editor sessions. Daily/backlog callers excluded. |
| `a0c9470` | `585ca03` — native modal focus, stable views, slash-menu bounds. Sidebar visibility already correct; daily drawer excluded. |
| `cca4dec` | Skipped: retain existing action paths/endpoint IDs; public/auth/calendar moves excluded. |
| `0aea1d9` | Skipped: agent transport/evidence parsing. |
| `c6006e3` | `b79b8eb` — extract save controls and remove unused modes; shared hook/context paths retained. |
| `e9d1548` | `9088481` — focused dialog control owns deletion confirmation. |
| `446e51f` | `8e3213f` — notebook destinations and matching body excerpts. |
| `ebe0092` | Skipped: Daftar has no restrictive sideEffects list or relocated endpoint aliases; daily registration excluded. |
| `ce762a1` | `2a58e8d` — restore visible Write/Split/Preview controls. |

### Adaptation decisions

- Preserved static routes, plain single-user model functions, stable router-root workspace ownership,
  props-based templates, title/seed/database ignores, and template creation/navigation/deletion guards.
- Retained documented shared hook/context/action paths instead of upstream colocation. This avoids
  changing production endpoint IDs; future syncs must map upstream's new paths to the retained local paths.
- Kept Unicode case folding and full-body relevance ranking in server search. Exact body substrings get
  bounded surrounding excerpts; fuzzy non-substring matches retain the first-line fallback.
- No schema changes, migrations, dependencies, auth, daily, agents, or public/blog features were introduced.

### Verification

- Test and typecheck passed before each adapted-change commit.
- Final: **23 test files / 167 tests**, typecheck, production build, and `git diff --check` passed.
- Reproduced regressions before implementing capture navigation, view/split persistence, recent search,
  save status/creation retry, route resume, deletion keyboard ownership, notebook destinations/excerpts,
  and the review finding. Session-position test was added alongside its new module.
- Fresh read-only review found one important async race: creation retry used the current selection after
  awaiting the server. `aaa2d61` passes the captured ID; its delayed-response/navigation regression failed
  before the fix and passed afterward with the full suite.
- Production Chromium against disposable SQLite, loopback-only server:
  capture body focus and persistence; editor identity through Write/Split/Preview and undo;
  Mod-F document search and Mod-K recent/notebook search; modal reverse-Tab wrap/default Cancel+Enter;
  root resume/reload; 375px and landscape layouts without horizontal overflow; offline creation/save
  recovery; template focus/Escape; three themes; drawing insertion from options; private no-store HTTP.
- Browser harness adjustments: disambiguated duplicate New note controls, hovered the note before its
  delete action, selected normal editor mode for text entry, and allowed search query strings in URLs.
- Diagnostics: large build chunks, SSR lazy-module preload warning, and Excalidraw font-worker fallback,
  consistent with the prior sync's recorded diagnostics. Offline tests intentionally caused request errors.

Firefox, WebKit, Docker/deployment, and full drawing save/reload were not exercised in this sync.
No remaining sync blockers.

## 2026-11-24 — reviewed through `d62967f`

Reviewed `ad37cf0..d62967f`, oldest first. The range contains one mixed commit.
Daftar started at `cfcdc36`; existing untracked `.opencode/` work was preserved.
The local, gitignored `AGENTS.md` checkpoint is now `d62967f`.

| Upstream | Decision |
| --- | --- |
| `d62967f` | Notes portions synced as `99d9396`: component lifecycle setup, async Excalidraw loading, and first-slash menu positioning. Exclusions below. |

### Adaptation and exclusions

- Private synchronous setup functions own resource refs, subscriptions, and cleanup in the
  editor, Markdown diagrams, drawing modal, slash menu, preview panel, templates dialog,
  workspace provider, and notes route layout.
- Preserved Daftar's props-based templates/editor, static route imports, stable router-root
  workspace, escaped SSR previews, unsaved-drawing guards, and `source: "daftar"` metadata.
- Explicit slash-menu positioning no longer reads Solid 2's still-uncommitted open signal;
  viewport callbacks retain the open-state guard. The upstream browser regression is covered
  here by a real-CodeMirror Vitest test.
- Excluded daily/agent/backlog, auth, public Home/About/language/reading-progress, post/project
  management, and app-wide SidebarLayout/Document/theme refactors. These belong to the blog's
  shell and workflows outside the notes source paths. Upstream-only documentation and test
  fixtures were not copied.
- No schema migration or dependency change.

### Verification

- Existing baseline: 155 tests passed. The new first-slash test failed before the fix and
  passed afterward.
- Before the sync commit: 22 test files / 156 tests, `bun run typecheck`, production build,
  and `git diff --check` passed. Fresh read-only review found no issues.
- `playwright-cli` Chromium checks against the production build and disposable SQLite passed:
  first-slash position/Escape and filtered insertion; captured sidebar shortcut; template
  focus/current-note fill/Escape/remount; light/dark/Omablue diagrams; drawing mount/cancel,
  unsaved-change recovery, save/reload and preview editing; editor/preview remounts, note
  navigation, 375px layout, and private no-store SSR.
- A database self-check confirmed the saved rectangle, Daftar drawing metadata, and a persisted
  edit made after remounting. All browser writes used a disposable database.
- Diagnostics: build reported large chunks; Excalidraw logged font-worker subsetting fallback
  while rendered diagrams passed. Development-server hydration warnings were also observed;
  the production checks above passed.
- A disposable checkout of pre-sync `cfcdc36` reproduced the hydration/SSR-preload and
  font-worker diagnostics. Cancelled baseline SSR responses also logged stream-close errors;
  the synced server logged an interrupted-stream pipe error during browser navigation.

Firefox, WebKit, and deployment were not exercised. No remaining sync blockers.

## 2026-11-23 — reviewed through `ad37cf0`

Reviewed `a2fb0ee..ad37cf0` from `~/Personal/amirahmadzadeh.com`, oldest first, on November 22–23.
Daftar started at `a024930`. The local, gitignored `AGENTS.md` checkpoint is now `ad37cf0`.

| Upstream | Decision |
| --- | --- |
| `29de245` | Synced as `633aa54`: clear the search query after selecting a note. Daily-workspace case excluded. |
| `a0220bb` | Skipped: agent planning/review UI, daily-save changes, `NotesAgentPlan`, and agent-only `syncSavedNote`. |
| `edb19bc` | Skipped: upstream Hetzner deployment documentation and removed agent design/plan. |
| `3ec8c4e` | Skipped: AI-provider internals. |
| `944198e` | Skipped: agent plan/trace ID generation. |
| `b9c65f9` | Skipped: transaction-bound repository registry for shared daily/agent transactions; Daftar retains plain model functions. |
| `1debc35` | Skipped: user/auth, post, and project repositories. |
| `edcd5ba` | Skipped: daily-workspace action refactor. |
| `89ae0c9` | Skipped: daily-workspace split, colocated actions, and daily-only loading skeleton. |
| `c7ce0b5` | Notebook portions synced as `7963297`; adaptations below. Daily/agent/auth and their rollout plumbing excluded. |
| `da4b8b7` | Skipped: upstream release-verification report; Daftar verified independently. |
| `ed2a6fa` | Skipped: merge has no diff from its reviewed second parent `da4b8b7`. |
| `b825eb2` | Skipped: agent model selection. |
| `1dd932b` | Skipped: daily planning and weekly-review workflows. |
| `ad37cf0` | Skipped: ChatGPT authorization and credentials for agents. |

### Save/search hardening (`c7ce0b5`)

- Atomic original-value checks merge disjoint title/body edits and surface competing edits.
- Per-note drafts survive saves and navigation, with inspect/keep-both/discard/retry controls.
  Unversioned old-client saves produce idempotent recovery copies.
- Lists carry metadata; selected bodies load on demand. Debounced server search preserves
  Unicode matching and full-body relevance, returning at most 50 bounded results.
- Initial previews escape raw Markdown/HTML until hydration. SSR cleanup is browser-independent;
  dynamic HTML and server-function responses use `Cache-Control: private, no-store`.
- Daftar keeps plain single-user model functions, static routes, native edit validation, and
  existing template/navigation guards. No schema migration or dependency was added.
- Stable router-root workspace ownership preserves drafts across notebook/list navigation;
  `beforeunload` protects hard exits. Agent-only `syncSavedNote` and upstream's workspace-exit
  guard are omitted.

### Verification

- `29de245`: regression reproduced, then 130 tests and typecheck passed before commit.
- `c7ce0b5`: regressions reproduced, then 155 tests, typecheck, and production build passed.
- Chromium and HTTP checks used disposable SQLite databases: unopened-body/Unicode search and
  query reset, disjoint and competing two-tab edits, retained drafts across notebook/list navigation,
  keep-both recovery, failed-save retry/discard, old-client recovery idempotency, template creation
  and reload, hydrated previews, escaped/private SSR, and 375px/landscape layouts.
- A fresh reviewer found draft-lifetime and search matching/ranking regressions. Targeted tests
  reproduced them; fixes passed and received follow-up approval.

Search scans full bodies on the local server; cost grows with corpus size. The production build
reports large editor/diagram chunks. Browser verification covered Chromium; Firefox, WebKit,
and Docker deployment were not exercised.
