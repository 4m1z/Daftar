# Upstream notes sync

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
