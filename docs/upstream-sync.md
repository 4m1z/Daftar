# Upstream notes sync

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
