# PLAN_stockfish-19-upgrade — rs7-chess

## Title
Update Stockfish npm package from 18.0.8 to 19.0.2

## Background (checked before writing this plan)
- Installed now: stockfish 18.0.8. `npm view stockfish@19.0.2` confirms 19.0.2 exists (unpacked ~205 MB).
- node_modules/stockfish/bin (18.0.8) ships: stockfish.js/.wasm, stockfish-18.js/.wasm,
  stockfish-18-single.js/.wasm, stockfish-18-lite.js/.wasm, stockfish-18-lite-single.js/.wasm,
  stockfish-18-asm.js.
- next.config.mjs lists these under `outputFileTracingExcludes` for `/api/analysis/**` — it is an
  **exclude** list (keeps the ~113 MB full builds out of the Vercel functions), not an include list.
  Every file *except* lite-single is excluded, so the server WASM engine (`initEngine('lite-single')`
  in enrichPositionsStockfish.ts) still gets traced in. The 19 list must keep that same shape.
- public/stockfish/stockfish.wasm is byte-identical to public/stockfish/stockfish-18-lite-single.wasm
  and nothing in src/ references it. The loader's built-in default wasm name is "stockfish.wasm"; in
  the browser it locates the wasm by replacing .js with .wasm on its own URL, so the stray copy looks
  like an unused leftover — confirmed or ruled out in step 8.
- public/stockfish/stockfish-18-lite-single.js (20,680 bytes) differs from the 18.0.8 bin copy
  (21,429 bytes): the public copy came from an earlier 18.x. Not a problem; it is replaced anyway.

## Plan
- [x] 1) Install stockfish 19.0.2 via the safe-install skill (approval asked there) — no package.json edit:
  npm install stockfish@19.0.2 --save-exact --legacy-peer-deps
- [x] 2) List node_modules/stockfish/bin and read the package's README/package.json; record the actual
  19.0.2 file names in Changes, and check that the Node entry point still accepts
  `initEngine('lite-single')` and still exposes `sendCommand` / `listener`. Stop and report if the
  names, variant keys or API changed in a way that this plan doesn't cover.
- [x] 2b) Strength comparison, 18 lite vs 19 lite (read-only, LOCAL database, user decision
  2026-12-23) — decides whether the upgrade goes ahead at all:
  - Random sample of positions from local tpos_positions (pos_fen); nothing written to the DB.
  - Evaluate each at STOCKFISH_DEPTH (16) with: native binary from STOCKFISH_PATH in
    .env.locallocal (reference), 18 lite-single (public/stockfish/stockfish-18-lite-single.js/.wasm —
    the wasm is the same size as 18.0.8's), 19 lite-single (node_modules/stockfish).
  - Report for each lite engine vs native: mean absolute cp difference, best-move agreement %, and
    time per position. Scratch script in the scratchpad, not in the project.
  - Sample size and mate-score cap are test-only parameters (not project constants) — stated with
    the results for the user to accept or rerun.
  - If 19 lite is clearly further from native than 18 lite: stop, and the user decides whether to
    revert to 18.0.8 (npm install stockfish@18.0.8 --save-exact --legacy-peer-deps).
- [x] 3) public/stockfish/: copy the 19 lite-single .js and .wasm from node_modules/stockfish/bin,
  then delete stockfish-18-lite-single.js and stockfish-18-lite-single.wasm.
- [x] 4) src/lib/stockfish.ts line 153: change the Worker URL to the 19 lite-single .js file name.
- [x] 5) next.config.mjs: replace the stockfish-18* entries in `outputFileTracingExcludes` with the
  19.0.2 file names — every build except lite-single, same shape as now (plus stockfish.js/.wasm if
  19 still ships them).
- [x] 6) src/lib/analysis/enrichPositionsStockfish.ts: `StockfishWasm.send()` — change
  `this.engine.sendCommand(cmd)` to `this.engine.processCommand(cmd)` (19 API, found in step 2; agreed
  with the user 2026-12-23). Update the function header comment / CHANGE HISTORY to match.
- [x] 7) Grep the whole project (outside node_modules) for any remaining "stockfish-18" or "18.0.8"
  references (docs/Dataflow.md, the /owner/constants page, comments) and list them. Code/comment
  references get fixed; any docs/Dataflow.md change is proposed in chat first (project documentation
  goes through #plan/#code on its own).
- [x] 8) Stray public/stockfish/stockfish.wasm: in the browser test (Testing below), check in DevTools →
  Network which .wasm the worker requests. If it requests only the 19 lite-single wasm, delete
  stockfish.wasm (agreed with the user first); if it requests stockfish.wasm, replace it with the 19
  lite-single wasm instead.
- [x] 9) Engine-version dependence check: grep for anything keyed on the engine version or evaluation
  scale (stored engine name/version column, "Stockfish 18" strings, cp thresholds tuned to 18,
  `STOCKFISH_DEPTH` "saved at depth" logic). Report findings in Changes; no DB change expected —
  existing 18 evaluations stay as they are and are mixed with 19 ones.
- [x] 10) npx tsc --noEmit and npm run build pass; confirm in the build output that the
  /api/analysis function traces include the 19 lite-single wasm and not the full builds.

## Changes
### Step 1 — package.json / package-lock.json
- stockfish 18.0.8 -> 19.0.2 (pinned exact) via npm install, approved through safe-install
- Version 0.1.54 -> 0.1.55 (#commit)
### Step 2 — findings (no files changed)
- node_modules/stockfish/bin (19.0.2): stockfish-19.js/.wasm (~99 MB), stockfish-19-single.js/.wasm
  (~99 MB), stockfish-19-lite.js/.wasm, stockfish-19-lite-single.js (28,360 B) / .wasm (1,845,971 B),
  stockfish-19-asm.js. Same pattern as 18 with "19", but **plain stockfish.js / stockfish.wasm are
  no longer shipped**.
- The lite builds now use a much smaller net (lite-single wasm 1.8 MB vs 7.3 MB in 18). README:
  lite engines are "quite a bit weaker" than full; this was already true with 18-lite.
- index.js / scripts/findEngine.js: `initEngine('lite-single')` unchanged (now returns the engine
  synchronously; `await` on it is harmless).
- **API change:** the 19 Node engine object exposes `processCommand(cmd)`, not `sendCommand(cmd)`
  (`engine.sendCommand` is undefined). `listener` still works. Verified by running the 19
  lite-single engine from a scratch script: "id name Stockfish 19 Lite WASM", depth 12 search to
  bestmove e2e4 using processCommand + listener. enrichPositionsStockfish.ts `StockfishWasm.send()`
  calls `this.engine.sendCommand(cmd)`, which would throw with 19 → execution stopped here per step 2.
### Step 2b — strength comparison (read-only, LOCAL database, no files changed)
- The native binary in .env.locallocal (STOCKFISH_PATH=C:/Users/richa/tools/stockfish/stockfish.exe)
  does not exist on this PC, so the reference was changed (user decision 2026-12-23) to the full-network
  WASM build stockfish-19-single from node_modules, searched to depth 20.
- 200 random positions from local tpos_positions; lite engines at STOCKFISH_DEPTH 16, Threads 1,
  Hash 128, ucinewgame per position. Test-only parameters: sample 200, mate scored as ±1000 cp,
  cp clamped to ±1000 before differencing. Script:
  C:\Users\richa\AppData\Local\Temp\claude\s\554447013928\scratchpad\sfcompare.mjs
- Results vs reference:
  | Engine | mean abs cp diff | diff >= 100 cp | best-move agreement | avg time/position |
  |---|---|---|---|---|
  | 18 lite | 36.5 | 19/200 | 143/200 (72%) | 248 ms |
  | 19 lite | 20.5 | 12/200 | 149/200 (75%) | 280 ms |
  (reference full 19 at depth 20: 2,167 ms/position)
- Caveat: the reference shares 19's search and score scaling with 19 lite (not its network), which
  flatters 19 lite on cp difference more than on best-move agreement. Best-move agreement 75% vs 72%
  is within noise for 200 positions.
- Outcome: 19 lite is at least as close to the reference as 18 lite → user chose to continue (2026-12-23).
- Side finding (outside this plan): STOCKFISH_PATH in .env.locallocal points at a native binary
  that is missing on this PC, so local runs that use the native engine will likely fail.
### public/stockfish/ (step 3)
- Added stockfish-19-lite-single.js (28,360 B) and stockfish-19-lite-single.wasm (1,845,971 B),
  copied from node_modules/stockfish/bin; deleted stockfish-18-lite-single.js / .wasm.
- stockfish.wasm (the 18 lite-single wasm copy) left in place until step 8's browser check.
### src/lib/stockfish.ts (step 4)
- StockfishEngine.init: Worker URL → /stockfish/stockfish-19-lite-single.js
### next.config.mjs (step 5)
- outputFileTracingExcludes for /api/analysis/**: the stockfish-18* entries replaced by the
  stockfish-19* ones (full, single, lite, asm — everything except lite-single); the plain
  stockfish.js / stockfish.wasm entries removed because 19.0.2 no longer ships them.
### src/lib/analysis/enrichPositionsStockfish.ts (step 6)
- StockfishWasm.send: `this.engine.sendCommand(cmd)` → `this.engine.processCommand(cmd)` (19 API);
  helper header updated to say why. Same calls as the step-2 scratch run that searched to bestmove.
### src/types/stockfish.d.ts (step 7)
- Module declaration for 'stockfish': `sendCommand` → `processCommand`, and initEngine's return
  type `Promise<StockfishEngine>` → `StockfishEngine` (19 returns the engine synchronously; the
  existing `await` is harmless).
### Step 7 — remaining references
- No other "stockfish-18", "18.0.8" or "Stockfish 18" references outside node_modules / plans /
  archive (docs/Dataflow.md and the /owner/constants page have none). Existing "lite-single"
  mentions in comments, PipelineHelp.tsx and dataflow/sections.tsx are version-free and still true.
### public/stockfish/stockfish.wasm (step 8)
- User checked DevTools → Network: the worker requests only stockfish-19-lite-single.wasm →
  deleted the unused stockfish.wasm (user decision 2026-12-23). public/stockfish now holds only the
  19 lite-single .js and .wasm.
### Step 9 — engine-version dependence (no files changed)
- No engine name/version is stored anywhere: teva/tgev/tpose/tmgev keep only cp, depth and best move.
- Re-evaluation is keyed on depth only (`pose_depth < target_depth`, `gev_depth < EXCLUDED.gev_depth`,
  etc.), so existing 18 evaluations at or above the target depth are kept and never redone by 19;
  new and deepened positions get 19 values. The two coexist in the same tables, as expected.
- Classification thresholds (STOCKFISH_BLUNDER_CP 200 / MISTAKE 100 / INACCURACY 50) are generic cp
  values, not tuned to 18; 19 lite's scores differ from 18 lite's by ~20–35 cp on average (step 2b),
  so a move near a threshold may classify differently from an older 18 evaluation.
### Step 10 — checks
- npx tsc --noEmit and npm run build pass.
- .next/server/app/api/analysis/evaluate-positions/route.js.nft.json traces only
  stockfish-19-lite-single.js/.wasm (plus index.js, package.json, scripts/); no /api/analysis route
  traces the full, single, lite or asm builds.

## Testing
- [ ] Open a game's analysis board, run Stockfish analysis, and confirm moves get evaluated
  (cp scores, best moves, blunder/mistake marks appear) with no worker error in the browser console
- [ ] On the same page, DevTools → Network: filter "stockfish" and note which .wasm the worker
  requests — expected stockfish-19-lite-single.wasm only; report whether stockfish.wasm is requested
  (decides step 8)
- [ ] Use the deep/infinite analysis panel and confirm depth climbs and lines update
- [ ] Owner → Pipeline (games): run the evaluate-positions step on a small batch and confirm it
  completes and the log shows positions evaluated (locally STOCKFISH_PATH is set, so this tests the
  native path unless the binary is restored or STOCKFISH_PATH is removed from .env.locallocal)
- [ ] After deployment: confirm the 04:20 UTC /api/analysis/evaluate-positions cron log on Vercel shows
  positions evaluated with no "processCommand"/"sendCommand" errors (this is the 19 WASM path)
- [ ] After deployment: confirm the 05:20 UTC /api/analysis/evaluate-game-endings cron log on Vercel
  shows game endings evaluated with no engine errors (same 19 WASM path)
- [ ] After deployment: confirm the 05:40 UTC /api/analysis/deepen-popular-positions cron log on Vercel
  shows positions deepened with no engine errors (same 19 WASM path)
