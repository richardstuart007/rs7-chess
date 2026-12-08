# PLAN_rs7-setup — rs7-chess

## Title
Set up rs7-chess as a new rs7 project from the copy of chess (steps 3–9 of C:\claude\rs7\rs7-steps.txt, renumbered 2026-12-08 when step 6 "Project .gitignore" was added)

Old project: `chess` → `rs7-chess`. Old local databases: `local_chess`, `local_chess_masters`.
`.env.localprod` still points at the OLD live Neon databases: it is not to be used or changed until step 12.

## Plan

### 3) Git and GitHub
- [x] `git init -b main`; private repo `richardstuart007/rs7-chess` created; `origin` → https://github.com/richardstuart007/rs7-chess.git (checked with `git remote -v` and `gh repo view`). Nothing committed or pushed.
- [x] Check gh is signed in as richardstuart007 (confirmed: logged in, active account, scopes include repo):
  gh auth status

### 4) Databases & .env
- [x] User created both databases in pgAdmin as copies of the old ones (each statement run on its own):
  CREATE DATABASE "rs7-chess" TEMPLATE local_chess OWNER postgres;
  CREATE DATABASE "rs7-chess_masters" TEMPLATE local_chess_masters OWNER postgres;
- [x] Check the new databases have the same tables and row counts as the old ones (read-only, on local: `rs7-chess` vs `local_chess`, `rs7-chess_masters` vs `local_chess_masters`)
- [x] `.env.locallocal`: `POSTGRES_URL` → `rs7-chess`, `POSTGRES_URL1` → `rs7-chess_masters`. There is no `POSTGRES_DATABASE=` line. `.env` not edited (`locallocal` overwrites it); `.env.localprod` not touched

### 5) Update the shared references (from the agreed audit table)
- [x] a1. Imports: all 243 import lines (107 files, 98 in `src/` and 9 in `lib/cron-*.ts`) `'nextjs-shared/<module>'` → `'rs7-shared/<module>'`
- [x] a2. Config/build:
  - `package.json`: `"nextjs-shared": "github:richardstuart007/nextjs-shared"` → `"rs7-shared": "github:richardstuart007/rs7-shared"`
  - `next.config.mjs`: `transpilePackages: ['nextjs-shared']` → `['rs7-shared']`
  - `src/app/globals.css`: `@source "../../node_modules/nextjs-shared/src"` → `node_modules/rs7-shared/src`
  - `tailwind.config.ts`: `./node_modules/nextjs-shared/src/**/*` → `./node_modules/rs7-shared/src/**/*`
- [x] a3. Comments and text the app shows, `nextjs-shared` → `rs7-shared`: `lib/deconstruct-games.ts`, `lib/sync-games.ts`, `scripts/schema.sql` (2), `src/app/owner/{cache,layout,logging,page}`, `src/app/owner/constants/page.tsx` (keys and `consumers` strings kept matching), `chessdb_shared.ts`, `fideStaging.ts`, `PipelineLogTable.tsx`, `AppTab.tsx`, `FilterMultiCheckbox.tsx`, `FilterSelect.tsx`, `ChessComSearchPanel_shared.tsx`, `.claude/CLAUDE.md`
- [x] a4. Check: no `nextjs-shared` left outside `node_modules` and `docs/plans`
- [x] b) Old `C:\claude\github` paths: `.claude/CLAUDE.md` Global conventions path → `C:\claude\rs7` (the other two went with the deleted sections)
- [x] c) Old project names (decided 2026-12-08):
  - `package.json` `"name": "chess"` → `"rs7-chess"`; CLAUDE.md title → `# rs7-chess`; `purgePositions.ts` header "chess project" → "rs7-chess project"
  - `.claude/CLAUDE.md`: delete the four old-project sections (Origin and purpose, What's different, Critical lessons, Open decisions) and the Outstanding items section
  - `.claude/CLAUDE.md`: remove the pointer to the old plan file (keep the rule it explained); keep the `docs/Dataflow.md` reference
  - Ollama is not used: remove its block (with the "wokewatch" comment) from `.env.locallocal` and its section from `/owner/constants`
- [x] d) Old repos / `*.vercel.app`: only the `package.json` dependency (done in a2); no `*.vercel.app` addresses exist
- [x] Final search: no old names, paths, repos or addresses left (apart from `.env`, which `locallocal` overwrites, and `.env.localprod`, which is not touched)

### 6) Project .gitignore
- [x] Replace `.gitignore` (currently `.vercel` and `.env*.local`, both covered globally) with:
  # Project-specific ignores only — common patterns in ~/.claude/shared/gitignore_global
  # .env* repeated here as a backstop: the global file is on Google Drive and is silently skipped if Drive isn't available
  .env*
- [x] `.vscode/` is NOT ignored (decided 2026-12-08: project-specific, so `.vscode/settings.json` is committed)
- [x] `AGENTS.md` is covered by the global file (line already present); it isn't tracked here (no commits yet), so no `git rm --cached` is needed. Confirm with:
  git check-ignore -v AGENTS.md .env .env.locallocal .env.localprod

### 7) #reinstall
- Done before step 6 was added. `.env` then pointed at `local_chess` (the old local database, not production), so the build did not touch production
- [x] `#reinstall` run: `rs7-shared` 2.1.99 (commit 592f70e2) installed, `npx tsc --noEmit` and `npm run build` passed
- [x] Check the installed `rs7-shared` commit (592f70e2) is the latest commit pushed to `richardstuart007/rs7-shared`

### 8) Test locally (user, `locallocal` only)
- [x] Pages styled correctly (Tailwind `@source` → rs7-shared)
- [x] `/owner` loads: the Logging and Cache tabs work
- [x] `/owner/constants`: the env-var `consumers` entries show their descriptions, and there is no Ollama section
- [x] New rows land in `rs7-chess` / `rs7-chess_masters`, not `local_chess` / `local_chess_masters`

### 9) #commit
- [x] Check no secrets will be committed (every .env file ignored, none in the status list) — checked 2026-12-08: all three .env files ignored, none of the 175 status entries is an .env file or AGENTS.md:
  git check-ignore .env .env.locallocal .env.localprod
  git status --short
- [x] Manual SQL from earlier steps confirmed as run (the two CREATE DATABASE statements in step 4: confirmed by the user 2026-12-08)
- [x] `#commit`: type-check and build, patch version bump, first commit (`git add -A`), push, then this plan moved to docs/archive and that move committed and pushed
- [x] Check the commit is on GitHub (ab73a34 pushed, main tracking origin/main):
  git log --oneline -3
  git status -sb

## Changes
### Step 3 — git and GitHub
- Local repo initialised on `main`; private GitHub repo `richardstuart007/rs7-chess` created; `origin` set. An early `git add .` staged 173 files (since out of date; step 8 uses `git add -A`)
### Step 4 — .env.locallocal
- `POSTGRES_URL` → `rs7-chess`, `POSTGRES_URL1` → `rs7-chess_masters` (were `local_chess` / `local_chess_masters`)
### Step 5 — nextjs-shared → rs7-shared (115 files)
- Every `nextjs-shared` replaced with `rs7-shared` in `src/`, `lib/`, `scripts/schema.sql`, `package.json`, `next.config.mjs`, `tailwind.config.ts` and `src/app/globals.css`: 243 import lines in 107 files, plus config entries, comments and Constants-page text
### .claude/CLAUDE.md
- `nextjs-shared` → `rs7-shared`; title → `# rs7-chess — project skill file`; Global conventions path → `C:\claude\rs7`
- Deleted Origin and purpose, What's different, Critical lessons 1–10, Open decisions and Outstanding items
- Purge exception: removed the pointer to the old plan file `2-build-position-tree-swift-ritchie.md`, kept the explanation of why `gd_positions_purged` must stay, kept the `docs/Dataflow.md` reference
### package.json
- `"name": "chess"` → `"rs7-chess"`; dependency → `"rs7-shared": "github:richardstuart007/rs7-shared"` (npm re-sorted it alphabetically during #reinstall)
### src/lib/analysis/purgePositions.ts
- Header comment: "chess project" → "rs7-chess project"
### src/app/owner/constants/page.tsx
- `nextjs-shared/...` keys and `consumers` → `rs7-shared/...`; Ollama section removed (Ollama not used)
### .env.locallocal (Ollama)
- Removed the Ollama block and its "same setup as wokewatch" comment
### Step 6 — .gitignore
- Replaced `.vercel` / `.env*.local` with the two comment lines and the `.env*` backstop. `.vscode/` stays tracked (project-specific). `git check-ignore -v` confirms: `AGENTS.md` matched by the global file (line 55), `.env`, `.env.locallocal`, `.env.localprod` matched by `.gitignore` line 3; a `git add -A --dry-run` adds no `.env`, `AGENTS.md`, `node_modules` or `.next`
### Step 7 — #reinstall
- Fresh install (no node_modules/lockfile/.next existed); `rs7-shared` resolution forced for `rs7-shared` in place of the skill's `nextjs-shared`; `rs7-shared` 2.1.99 (commit 592f70e2); new `package-lock.json`; `tsc` and build passed (43 routes)
### Step 10 — Claude memory
- `~/.claude/projects/c--claude-rs7-rs7-chess/memory` was a plain folder: moved into `~/.claude/shared/memory/c--claude-rs7-rs7-chess` and replaced with a junction
### package.json (#commit)
- Version 0.1.51 → 0.1.52 (patch bump)
### docs/plans
- `PLAN_rs7-rename.md` merged into this plan and removed (only one plan file, per rs7-steps.txt step 2)
### Checks (#code, 2026-12-08) — read-only, no files changed
- Step 3: `gh auth status` — logged in as richardstuart007 (active account; scopes gist, read:org, repo, workflow)
- Step 4 (on local): `local_chess` vs `rs7-chess` — 19/19 tables, every row count equal except `xlg_logging` (58,883 vs 58,881). The 2 extra rows in the old database are `tpl_players` reads logged at 2026-12-08 05:15 UTC by the #reinstall `npm run build`, which used the copied `.env` (still pointing at `local_chess`). `local_chess_masters` vs `rs7-chess_masters` — 8/8 tables, 1,094,589 rows each, no differences
- Step 7: installed `rs7-shared` commit 592f70e2 = latest commit on `richardstuart007/rs7-shared` `main` ("Archive completed plan files", 2026-12-08 01:59 UTC)

## Testing
- [ ] Pages styled correctly (Tailwind `@source` → rs7-shared)
- [ ] `/owner` loads: the Logging and Cache tabs work
- [ ] `/owner/constants`: the env-var `consumers` entries show their descriptions, and there is no Ollama section
- [ ] New rows land in `rs7-chess` / `rs7-chess_masters`, not `local_chess` / `local_chess_masters` (check a project table, e.g. after a sync — not `xlg_logging`)
