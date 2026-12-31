# PLAN_export-prod-to-sqlite-r2 — rs7-chess

## Title
Export the main prod database to one SQLite file on R2 for the chess phone app

### Changed by the user, 2027-01-01 (replaces the matching parts of the scope and proposals below)
- **C1. Date limit:** only games with `gd_end_time` on or after `DEFAULT_DATE_FROM_Player` (midnight
  UTC), for the players in `SNAPSHOT_EXPORT_PLIDS`. Always read from the constant.
- **C2. Only five tables,** instead of every table except three:

| Table | Rows |
|---|---|
| `tgd_gamesdecon` | the games in C1 |
| `tgam_game_positions` | `gam_gdid` is one of those games |
| `tgev_game_evals` | `gev_gdid` is one of those games |
| `tpos_positions` | `pos_id` is a `gam_pos_id` or `gam_resulting_pos_id` of those tgam rows, or `pos_fen` is a `gev_fen_after` of those tgev rows |
| `tpose_positions_eval` | `pose_pos_id` is one of those positions |

- **C3. Exactly the same schema:** the app uses this file as its own database and writes to it. The
  tables are created with the SQL in `SCHEMA_STEPS` (rs7-chess-native `src/constants.ts`) exactly as it
  is, not STRICT. The columns and their order are compared with the live database first.
- **C4. Check after building:** every `gam_pos_id`, `gam_resulting_pos_id` and `pose_pos_id` in the file
  has its `tpos_positions` row. Empty ids are allowed.
- Data written on the phone no longer needs a separate database.
- **C6. Any database:** no prod check; export from whichever database the server is using (user,
  2027-01-01, replaces "prod only" and P2). The result still names the database.
- **C5. Export button only:** no nightly or automatic export (user, 2027-01-01).
- Kept: prod only, `texp_export` (version 1), the file name, the .tmp build and rename, the row count
  check, the upload by hand.

Checked on prod, 2027-01-01 (read-only counts):
- 19,156 games, 180,934 tgam, 61,816 tpos, 25,938 tpose and 1,316 tgev rows: exactly as the user expected
- C4 passes today: no missing positions. 19,036 tgam rows have an empty `gam_resulting_pos_id`
- `SCHEMA_STEPS` matches prod: columns, order, NOT NULL, DEFAULT and indexes

Settled, 2027-01-01:
- **Q1. Schema steps** (read in the app's `syncDatabase.ts` and rs7-shared-native's `db_start.ts`, with
  the user's permission): the app adds its own record of the steps (`xsp_schemasteps`) after the
  download, so the file must not contain that table. But the app rejects a file whose SQLite
  `user_version` is not the number of `SCHEMA_STEPS`, now 5. So the export sets `user_version` to the
  number of statements in `SNAPSHOT_EXPORT_SCHEMA`
- **Q2. `pos_reached`:** copied as stored (user): counting the games before 2024 too gives a true count

### Agreed scope
- **Source:** always the main prod database (`POSTGRES_URL`). Read-only: the export never writes to
  Postgres.
- **Not exported:** the Masters database (`POSTGRES_URL1`), in full.
- **Tables:** every table in the main database, listed from the live database so new tables are
  picked up automatically, except `xlg_logging`, `tmst_master_players` and `tfpl_fide_players`.
- **Players:** only `stricade` (`pl_plid` 1) and `astarrboy` (`pl_plid` 2), held as ids in a constant
  for exported players. The export looks up each `pl_player` in `tpl_players` from the id, because the
  other tables store the player's name. It stops with an error if an id is not found.
- **Schema:** same table and column names as Postgres. The consuming app decides which tables it uses.
- **Flow:** prod Postgres → one `.db` file → R2 → phone.

### How bridge-tracker does it (read 2027-01-01, with the user's permission)
- An /owner "Snapshot Export" tab calls a server action (`exportSnapshot.ts`), which reads each table
  with `table_query` (`skipCache: true`) and passes the rows to `writeSnapshotDb.ts`.
- Writer: Node's built-in `node:sqlite`, no install. STRICT tables, primary keys, prepared inserts in
  one transaction, then indexes and VACUUM. Built as `.tmp` and renamed only when complete.
- `texp_export` holds one row about the export (version, export time, newest date).
- Only runs locally (`NEXT_PUBLIC_APPENV_ISDEV`), against whichever database the server is using.
- The file goes in `exported_data/` (not in git); the user uploads it to R2 by hand. No upload code,
  packages, credentials or manifest.
- The app attaches the file read-only beside its own database, and checks version and columns first.
- Its limits: 100 MB largest file, 120 seconds per download. R2 sends the file uncompressed.
- `DESIGN_PATTERNS.md` has no entry for this pattern.

### Differences needed for chess
- Tables and columns come from the live database, not a hand-written list.
- The player filter, and always prod.
- Much larger file, so the phone app will need higher limits than bridge-tracker's.

### Measured on prod, 2027-01-01
- Exported tables in Postgres: about 313 MB of data plus about 76 MB of indexes.
- `gd_pgn` is 192 MB as plain text. Postgres can compress long text and SQLite does not, so the `.db`
  may be larger than the Postgres figure suggests.
- The two agreed players are the only ones in prod, so the filter removes nothing today:

| Rows | stricade | astarrboy |
|---|---|---|
| Games (`tgd_gamesdecon`) | 38,558 | 38,571 |
| Moves (`tgam_game_positions`) | 326,277 | 302,964 |
| Habits (`thab_habits`) | 18,070 | 15,781 |

### Player filter by table

| Tables | Filter |
|---|---|
| `tpl_players` | `pl_plid` |
| `tplr_player_ratings`, `tgd_gamesdecon`, `thab_habits`, `wk_gr_gamesraw` | the table's own player column |
| `tgam_game_positions`, `tgev_game_evals` | the game belongs to an exported player |
| All others, including `tpos_positions` and `tpose_positions_eval` | none: no player column, exported in full |

### Proposals to agree
- **P1.** Mirror bridge-tracker: an /owner Snapshot Export tab, `table_query`, `node:sqlite`, STRICT
  tables, `texp_export`, `exported_data/`, and upload to R2 by hand.
- **P2.** Always prod: refuse to run unless `POSTGRES_DATABASE_LOCATION` is `prod`, so the user runs
  it with the app started on localprod.
- **P3.** A new table that has a player column or a game id but no filter rule stops the export with
  an error, so another player's data can't slip in.
- **P4.** Include the indexes; confirm after the trial export.
- **P5.** Constant names: `SNAPSHOT_EXPORT_PLIDS` = [1, 2], `SNAPSHOT_EXPORT_EXCLUDED_TABLES`,
  `SNAPSHOT_EXPORT_FOLDER` = `exported_data`, `SNAPSHOT_EXPORT_DB_FILENAME` = `rs7-chess-snapshot.db`,
  `SNAPSHOT_EXPORT_DB_VERSION` = 1.

## Plan
- [x] Read bridge-tracker's export and check `DESIGN_PATTERNS.md`
- [x] Agree P1 to P5 (agreed by the user's `#code`, 2027-01-01)
- [x] `src/lib/constants.ts`: add the constants and the player filter rules, with matching entries in
      `src/app/owner/constants/page.tsx`; add `exported_data/` to `.gitignore`
- [x] New `writeSnapshotDb.ts`, copied from bridge-tracker with minimal changes: columns, types,
      primary keys and indexes come from the live database. Boolean to 1/0, jsonb to text, numeric to
      REAL, timestamp to text; stop with an error on any type without a mapping
- [x] New `exportSnapshot.ts`, copied the same way: the prod check, player lookup, exclusions and
      player filter. Row counts in the file must equal the rows read
- [x] New Snapshot Export tab on /owner, copied the same way
- [x] Run npx tsc --noEmit and npm run build
- [x] Settle Q1 and Q2
- [x] Constants (C1, C2, C3): add `SNAPSHOT_EXPORT_SCHEMA`, a copy of the app's five `SCHEMA_STEPS`
      statements. Remove `SNAPSHOT_EXPORT_EXCLUDED_TABLES`, `SNAPSHOT_EXPORT_PLAYER_FILTERS` and its
      type, and `SNAPSHOT_EXPORT_PLAYER_COLUMN`. Same changes on the Constants page, and list the
      export under `DEFAULT_DATE_FROM_Player`
- [x] `exportSnapshot.ts` (C1, C2, C3): read the five tables with the C1 and C2 rules, using joins (a
      version with NOT IN and OR ran for over 2 minutes; joins took 3 seconds). Before reading, compare
      columns and order with the live database, and stop naming the table and column if they differ
- [x] `writeSnapshotDb.ts` (C3, C4): create the tables from `SNAPSHOT_EXPORT_SCHEMA`, not STRICT, and set
      `user_version` (Q1); after building, run the C4 check and fail with a message naming the column and how many are missing
- [x] `SnapshotExport.tsx`: update the Help; show the date limit in the result
- [x] Run npx tsc --noEmit and npm run build. Test the column check and the C4 check with a deliberate
      fault, and compare `SNAPSHOT_EXPORT_SCHEMA` with the app's `SCHEMA_STEPS`
- [x] C6: remove the prod check from `exportSnapshot.ts`, and `SNAPSHOT_EXPORT_DATABASE_LOCATION` from
      the constants, the Constants page and the tab's Help. The "only runs locally" check stays
- [x] User runs a trial export; Claude checks the file (integrity, schema, the five tables,
      row counts, only the two players, the date limit) and records its size, plain and compressed,
      and the run time. Expected about 126 MB
- [x] Review the sizes with the user: indexes, and whether the download is practical on a phone
- [x] User uploads the file to R2; Claude checks the published copy is identical to the local one
- [x] Give the user the details for the phone app's own session: address, version, table list
      and the size and time limits it needs


## Changes
### src/lib/constants.ts, src/app/owner/constants/page.tsx
- New: `SNAPSHOT_EXPORT_PLIDS` (1, 2),
  `SNAPSHOT_EXPORT_FOLDER`, `SNAPSHOT_EXPORT_DB_FILENAME`, `SNAPSHOT_EXPORT_DB_VERSION` and
  `SNAPSHOT_EXPORT_SCHEMA` (an exact copy of the app's `SCHEMA_STEPS`), all on the Constants page
### src/lib/actions/exportSnapshot.ts (new)
- The server action: whichever database the server is using (C6), the two players, games from `DEFAULT_DATE_FROM_Player`, the five tables.
  Compares columns with the live database before reading any rows. Query logging is off, so it writes
  nothing to the database unless it fails
### src/lib/actions/writeSnapshotDb.ts (new)
- Writes the SQLite file with the app's schema and `user_version`, then checks row counts and that every
  position is there. A failure deletes the unfinished file
### src/ui/owner/snapshotExport/SnapshotExport.tsx (new), src/app/owner/page.tsx
- The Snapshot Export tab
### .gitignore
- `exported_data/`

### Checks (2027-01-01, prod, read-only)
- npx tsc --noEmit and npm run build pass. The build's one warning is in existing code
  (`enrichPositionsStockfish.ts`)
- `SNAPSHOT_EXPORT_SCHEMA` is identical to the app's `SCHEMA_STEPS`
- Caught, each with a clear message: a renamed, added or reordered column, a missing table, a missing
  position (unfinished file removed)
- A one-week export to a temporary folder worked: integrity ok, `user_version` 5, `texp_export` version 1
- The five queries at the full date range return the expected counts, each in under 5 seconds

### Check of the real export (2027-01-01, prod)
- 124.5 MB, 28.1 MB with gzip. 289,160 rows; every table's row count as expected
- Integrity ok, `user_version` 5, tables and indexes identical to the app's `SCHEMA_STEPS`
- Only the two players, games 2024-01-01 to 2026-12-31. No move, analysis or evaluation without its game
  or position
- Totals of ids, PGN length, evaluations and `pos_reached` equal prod's
- sha256 2b9f818d93adb1c28c891ac301ed6a50451fe7fd509e38c2d17f920244093b52
- Published at https://pub-13d8924a0e08436b9490bcbee03bb453.r2.dev/rs7-chess/rs7-chess-snapshot.db:
  downloaded once (60 seconds on this PC) and byte-for-byte the same as the local file
- The first attempt failed on a statement timeout left on Neon's shared connections by Claude's own
  checks, not by the export; the connections were reset

## Testing
- [ ] Open /owner, Snapshot Export tab, and click Export. The result names the database the app is
      running against. On prod it shows players stricade and
      astarrboy, games from 2024-01-01, a file of about 126 MB, and five tables: about 19,156 games,
      180,934 moves, 61,816 positions, 25,938 position evaluations and 1,316 game evaluations
- [ ] `exported_data` holds only `rs7-chess-snapshot.db`: no .tmp or -journal file
- [ ] Tell Claude it is done, and roughly how long it took. Claude then checks the file and its sizes
      before you upload it to R2
- [ ] /owner, Constants tab: the "Snapshot Export (phone app)" section is listed
