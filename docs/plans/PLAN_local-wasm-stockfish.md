# PLAN_local-wasm-stockfish — rs7-chess

## Title
Dev-only Stockfish engine switch: native binary by default locally, WASM (as production) on demand

## Background
- enrichPositionsStockfish.ts (`enrichPositionsStockfish`, `deepenPopularPositions`,
  `evaluateGameEndings`) — the only server-side engine users — today pick the native binary whenever
  `STOCKFISH_PATH` is set, WASM otherwise. Production (Vercel) has it unset → WASM, for both the crons
  and the Owner → Pipeline buttons on the live site. Localhost silently differs.
- `.env.locallocal` and `.env.localprod` set `STOCKFISH_PATH=C:/Users/richa/tools/stockfish/stockfish.exe`,
  which does not exist on this PC (found 2026-12-23).
- Considered and rejected (user, 2026-12-23): (A) remove native entirely; (B) native with a warning only.
  Chosen: (C) a dev-only switch, default native, so a local run is always a deliberate choice of
  "native (local)" or "WASM (as production)", and production can never use native.
- Existing patterns reused: the page's global Depth / Batch controls (`globalDepth`, `globalBatchSize`
  in owner/pipelinegames/page.tsx) passed as query params by each step handler; `MyToggle` from
  rs7-shared (already used in owner/masterplayers); `NEXT_PUBLIC_APPENV_ISDEV` as the dev flag
  (already read by app/layout.tsx; false on Vercel).

## Proposed design (agree before #code — items marked ▶ are judgment calls)
- ▶ Engine values: two constants in src/lib/constants.ts — `STOCKFISH_ENGINE_NATIVE = 'native'`,
  `STOCKFISH_ENGINE_WASM = 'wasm'` (+ a `StockfishEngineType` union type). Query param name: `engine`.
- ▶ Server rule (one helper in enrichPositionsStockfish.ts, used by all three functions):
  native is *allowed* only when `NEXT_PUBLIC_APPENV_ISDEV === 'true'` AND `STOCKFISH_PATH` is set AND
  the file exists. Requested engine → native if requested and allowed, else WASM. **No engine given
  → native if allowed, else WASM** (so the Vercel crons, which pass nothing, always get WASM, and a
  local route call with no param gets native = the agreed local default).
- ▶ Native requested but not allowed (e.g. binary missing): run on WASM, and say so in the result
  (`engineNote: 'native unavailable — ran on WASM'`) rather than failing the step.
- Each of the three functions returns `engine` (the one actually used); the three routes accept
  `engine` and pass it in, and return it in their JSON; `logStart` messages include the engine.
- Page (owner/pipelinegames): new server action `getStockfishEngineAvailability()` → `{ nativeAllowed }`.
  ▶ When allowed: a `MyToggle` next to Depth / Batch, label "Native Stockfish (local)", **on by
  default**; off = "WASM (as production)". When not allowed (production, or binary missing): no
  toggle, just the text "Stockfish: WASM (as production)". The three step handlers add `engine` to
  their params. Each step's result message shows the engine used, e.g. "… — native (local)" /
  "… — WASM (as production)".
- `evaluateGameEndings`' parallel engines (`GAME_ENDINGS_CONCURRENCY_Player` = 4) stay — native only,
  as today; WASM stays single-instance.

## Plan
- [x] 1) Reinstall the native Stockfish binary at C:/Users/richa/tools/stockfish/stockfish.exe via the
  safe-install skill (official build from stockfishchess.org, Stockfish 19 to match the npm package;
  approval asked there). Env files unchanged — `STOCKFISH_PATH` stays in `.env.locallocal` and
  `.env.localprod`.
- [x] 2) src/lib/constants.ts: add `STOCKFISH_ENGINE_NATIVE`, `STOCKFISH_ENGINE_WASM`,
  `StockfishEngineType`; add both constants to /owner/constants (`CONSTANTS_SECTIONS`, with
  consumers in "file.ts: functionName" form). Also update the existing `STOCKFISH_PATH` env entry's
  description to say it is used only in dev and only when the engine switch is on native.
- [x] 3) src/lib/analysis/enrichPositionsStockfish.ts: add the engine-resolution helper and
  `getStockfishEngineAvailability()`; `enrichPositionsStockfish`, `deepenPopularPositions`,
  `evaluateGameEndings` take `opts.engine`, use the helper instead of `binPath ? … : …`, return
  `engine` (+ `engineNote` when native was requested but unavailable), and include the engine in
  their `logStart` message. Headers / CHANGE HISTORY updated.
- [x] 4) The three routes (api/analysis/evaluate-positions, evaluate-game-endings,
  deepen-popular-positions): read `engine` from the query string, pass it through, return it.
  Route headers updated.
- [x] 5) src/app/owner/pipelinegames/page.tsx: engine toggle / text next to Depth / Batch (MyToggle,
  rs7-shared), availability fetched on load; the three handlers send `engine`; result messages show
  the engine used. Fix the evaluate-positions help text, which wrongly says it "Uses the native
  Stockfish binary on the server" (it is WASM in production).
- [x] 6) Help / dataflow text describing the two engines — src/ui/dataflow/sections.tsx (engine
  rules ~line 640, game-endings concurrency ~line 847), src/ui/analysis/PipelineHelp.tsx (~line 111):
  reword to "WASM in production; locally, native by default with a dev-only switch to WASM".
- [x] 7) .claude/CLAUDE.md: replace the "Missing native Stockfish binary" outstanding item (resolved
  by step 1) and update the Production note's STOCKFISH_PATH sentence to describe the switch.
- [x] 8) npx tsc --noEmit and npm run build pass.

## Changes
### Step 1 — native binary (outside the repo)
- Downloaded official Stockfish 19 (GitHub official-stockfish/Stockfish release sf_19,
  stockfish-windows-x86-64-universal.zip, 81 MB) into the scratchpad, approved via safe-install;
  the zip holds one engine exe with the network embedded. Copied it to
  C:/Users/richa/tools/stockfish/stockfish.exe (the existing STOCKFISH_PATH). Test: "id name
  Stockfish 19", depth 20 from the start position in 0.4 s. Env files unchanged.
### src/lib/constants.ts
- New `STOCKFISH_ENGINE_NATIVE = 'native'`, `STOCKFISH_ENGINE_WASM = 'wasm'`, type `StockfishEngineType`.
### src/app/owner/constants/page.tsx
- Added both engine constants to the Stockfish Analysis section; updated the descriptions/consumers of
  NEXT_PUBLIC_APPENV_ISDEV (now also gates native) and STOCKFISH_PATH (dev only, switch on native).
### src/lib/analysis/enrichPositionsStockfish.ts
- New helpers `nativeStockfishPath` (dev + STOCKFISH_PATH set + file exists), `resolveStockfishEngine`
  (the agreed rule: native if requested-or-unspecified and allowed, else WASM; `engineNote` when native
  was asked for but unavailable), `createStockfishEngine` (replaces the three inline
  `binPath ? new StockfishProcess(...) : new StockfishWasm()` copies), and the server action
  `getStockfishEngineAvailability` for the page.
- `enrichPositionsStockfish`, `deepenPopularPositions`, `evaluateGameEndings`: new `opts.engine`;
  every return now includes `engine` and `engineNote`; logStart messages name the engine. Headers and
  the StockfishProcess comment updated. evaluateGameEndings keeps 4 parallel engines on native only.
### src/app/api/analysis/{evaluate-positions,evaluate-game-endings,deepen-popular-positions}/route.ts
- Read optional `engine` query param, pass it through; JSON result carries engine/engineNote. Headers
  document the param and gain a CHANGE HISTORY entry.
### src/app/owner/pipelinegames/page.tsx
- Engine toggle (rs7-shared MyToggle) beside Depth / Batch, shown only when the server reports native
  allowed, on by default, with its state text ("Native Stockfish (local)" / "WASM (as production)");
  otherwise the fixed text "Stockfish: WASM (as production)". Availability loaded with the players.
- The three evaluation handlers send `engine`; their results show "… — native (local)" or
  "… — WASM (as production)" (+ note) via new helper `engineResultText`. Display values computed
  above the JSX. Header gains a CHANGE HISTORY entry.
- Evaluate Positions help text corrected (it said the server always uses the native binary).
- Existing step-shape check: the toggle sits in the existing global-parameters row; no new
  tab/panel/table shape was added.
### src/ui/dataflow/sections.tsx, src/ui/analysis/PipelineHelp.tsx
- Engine wording updated: WASM always in production; locally native by default via the switch, or
  WASM to copy production; game-endings concurrency only on the native path.
### .claude/CLAUDE.md (private, not committed)
- Outstanding item replaced by a "Stockfish engines (dev switch)" note: rule, toggle, where the binary
  lives and how to reinstall it on another PC, and the localprod mixed-evaluations caveat.
### Step 8 — checks
- npx tsc --noEmit and npm run build pass.
### package.json
- Version 0.1.55 -> 0.1.56 (#commit)

## Testing
- [ ] Owner → Pipeline (games) on localhost: an "Engine" toggle sits beside Depth / Batch, on, reading
  "Native Stockfish (local)"; turning it off changes the text to "WASM (as production)"
- [ ] With the toggle on, Run step 5 (Evaluate Positions) on a small batch: the result reads
  "N evaluated — native (local)" and is noticeably quick
- [ ] Turn the toggle off and Run step 5 again: the result reads "N evaluated — WASM (as production)"
  and is slower
- [ ] Run step 8 (Evaluate Game Endings) and step 9 (Deepen Popular Positions) once each way: each
  result names the engine used, with no errors
- [ ] Rename C:\Users\richa\tools\stockfish\stockfish.exe temporarily and reload the page: no toggle,
  just "Stockfish: WASM (as production)"; steps still run on WASM. Rename it back afterwards
- [ ] /owner/constants shows STOCKFISH_ENGINE_NATIVE and STOCKFISH_ENGINE_WASM, and the updated
  STOCKFISH_PATH / NEXT_PUBLIC_APPENV_ISDEV descriptions
- [ ] After deployment: rs7-chess.vercel.app Owner → Pipeline (games) shows "Stockfish: WASM (as
  production)" and no toggle; the 04:20 / 05:20 / 05:40 UTC cron logs show the engine as wasm
