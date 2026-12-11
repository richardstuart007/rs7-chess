# PLAN_rs7-production — rs7-chess

## Title
rs7-chess moves onto its own production (relink Vercel project rs7-chess to GitHub richardstuart007/rs7-chess, keep the two existing Neon databases)

## Plan
- [x] P2) Ready check (read-only)
  - git status clean and main pushed (git status -sb shows no ahead/behind)
  - Table of every env var the code reads (process.env.* in src, lib, scripts, next.config.mjs and node_modules/rs7-shared/src) against the names in .env.localprod: flag read-but-missing and present-but-never-read (incl. NEXT_PUBLIC_PRIMARY_USERNAME — confirm whether needed)
  - List the vercel.json crons (path + schedule) and confirm each route exists under src/app
- [x] P3) Production database — KEEP
  - Confirm POSTGRES_URL and POSTGRES_URL1 in .env.localprod point at the two Neon databases (host + database name only)
  - Read-only SELECT: each connects and lists its tables
- [x] P4) Vercel — relink
  - STOP: user disconnects richardstuart007/chess and connects richardstuart007/rs7-chess (production branch main) in Vercel -> rs7-chess -> Settings -> Git; wait until user says done
  - Give the env var names Production must have (from P2); user checks Settings -> Environment Variables; POSTGRES_URL / POSTGRES_URL1 hosts must match .env.localprod (host + database name only)
- [x] P5) Crons
  - Crons come from this repo's vercel.json on the next deployment; confirm CRON_SECRET is in the P4 list
- [x] P6) First deployment
  - Claude runs:
    git commit --allow-empty -m "Trigger first rs7 production deployment"
    git push
  - User watches Vercel -> Deployments until Ready; if it fails, ask for the build log
- [x] P7) Test production
  - STOP: user checks and reports:
    - rs7-chess.vercel.app loads, styled
    - pages show production data (games, players)
    - Vercel -> Settings -> Cron Jobs lists all 9 crons
    - run one cron by hand (Cron Jobs -> Run, e.g. /api/cron/sync) and check its log
    - the deployment's source is richardstuart007/rs7-chess, not chess
- [x] P8) Record it
  - .claude/CLAUDE.md: add a "## Production" section — Vercel project rs7-chess + URL, GitHub repo, the two Neon databases (host + database name, no secrets), 9 crons
- [ ] P9) #commit
  - STOP: run the secrets check, report it, wait for user to type #commit:
    git check-ignore .env .env.locallocal .env.localprod
    git status --short

## Changes
### P2 — ready check (read-only, no files changed)
- git: main...origin/main, no ahead/behind; only untracked docs/plans/ (this plan)
- Env vars read by code vs .env.localprod: all 10 in .env.localprod are read (POSTGRES_URL, POSTGRES_URL1, POSTGRES_DATABASE_LOCATION, NEXT_PUBLIC_APPENV_ISDEV/DBHANDLER/LOG_I/LOG_D, CRON_SECRET, STOCKFISH_PATH, LICHESS_API_TOKEN). Read but missing: NEXT_PUBLIC_PRIMARY_USERNAME — only by the standalone CLI scripts lib/sync-games.ts and lib/deconstruct-games.ts (argv[2] ?? env ?? 'stricade'); not needed in production. PATH (rs7-shared OwnerSyncVersions_actions) is system. next.config.mjs reads none.
- vercel.json: 9 crons, every route exists under src/app/api/.../route.ts. Only /api/cron/sync checks CRON_SECRET.
### P3 — production databases (read-only)
- POSTGRES_URL → ep-cool-grass-atch2jgo-pooler.c-9.us-east-1.aws.neon.tech / neondb — connected, 17 tables
- POSTGRES_URL1 → ep-flat-silence-avdi23au-pooler.c-11.us-east-1.aws.neon.tech / neondb — connected, 8 tables
### P4 — Vercel relink
- User disconnected richardstuart007/chess and connected richardstuart007/rs7-chess (production branch main) in Vercel
- Production env vars: user confirmed all old vars still present; host / DBHANDLER=VERCEL_PG / STOCKFISH_PATH-unset checks not individually verified (user chose to assume correct and test)
### P5 — Crons
- CRON_SECRET is in the Production list; the 9 crons register from vercel.json on deployment
### P6 — First deployment
- Empty commit c5e6298 "Trigger first rs7 production deployment" pushed to origin/main (e79ebc9..c5e6298)
### P7 — Test production
- Deployment Ready; user confirmed production is working
### .claude/CLAUDE.md
- P8: added a "## Production" section at the end — Vercel project rs7-chess + URL, GitHub repo, the two Neon databases (host + database name, no secrets), the 9 crons, production env var names
### P9 — secrets check
- git check-ignore lists .env, .env.locallocal, .env.localprod (all ignored); git status --short: M .claude/CLAUDE.md, ?? docs/plans/

## Testing
- [ ] Open rs7-chess.vercel.app and confirm pages load, styled, with production games and players
- [ ] Vercel -> Settings -> Cron Jobs lists all 9 crons; after the next 03:00-05:40 UTC window, check their logs ran OK
- [ ] Deployment source shows richardstuart007/rs7-chess
