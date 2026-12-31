'use server'

//==============================================================================================
//  1) DESCRIPTION
//    exportSnapshot — the /owner Snapshot Export tab's server action: writes the exported
//    players' games, with their moves, analysis and positions, to one SQLite .db file
//    on this PC, which the phone app uses as its database.
//
//    Parameters: none
//
//    Returns: { ok: true, data } or { ok: false, error }, where data is
//      database       — POSTGRES_DATABASE_LOCATION, i.e. which database was exported
//      players        — pl_player of the exported players
//      date_from      — the oldest game date exported (DEFAULT_DATE_FROM_Player)
//      db_file_path   — the absolute path of the .db file
//      db_file_bytes  — its size
//      exp_results_to — the newest game date in the export
//      total_rows     — rows exported, all tables together
//      table_rows     — rows exported per table
//
//  2) NOTES
//    Exports whichever database the server is running against. Refuses to run unless
//    NEXT_PUBLIC_APPENV_ISDEV is 'true': Vercel can't keep the file, and a server action can be
//    called without opening the /owner page.
//    The tables are SNAPSHOT_EXPORT_SCHEMA's. Before any rows are read, their columns are compared
//    with the live database, and the export stops if they differ.
//    pos_reached is copied as stored: it counts all the web's games, not only those exported.
//    Every read passes noLog, so the export writes nothing to the database unless it fails.
//    The file is built under a temporary name, so a failed export leaves the previous one as it was.
//    The tables are read one after another, not in one transaction, so nothing else should be
//    loading (a sync, the pipeline or the crons) during an export.
//    Copied from rs7-bridge-tracker's exportSnapshot.ts. Different here: no JSON file,
//    the players, the date limit and the app's own schema.
//
//  3) CHANGE HISTORY
//    2027-01-01 — new
//==============================================================================================

import { mkdir, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import {
  DEFAULT_DATE_FROM_Player, SNAPSHOT_EXPORT_PLIDS, SNAPSHOT_EXPORT_FOLDER, SNAPSHOT_EXPORT_DB_FILENAME
} from '@/src/lib/constants'
import { checkColumns, snapshotColumns, writeSnapshotDb } from '@/src/lib/actions/writeSnapshotDb'

export type ExportSnapshotResult = {
  database:       string
  players:        string[]
  date_from:      string
  db_file_path:   string
  db_file_bytes:  number
  exp_results_to: string
  total_rows:     number
  table_rows:     Record<string, number>
}

export type ExportSnapshotResponse =
  | { ok: true; data: ExportSnapshotResult }
  | { ok: false; error: string }

type QueryParam = string | number

//
//  The Postgres column types the export knows, each with the cast that makes the driver return a
//  value SQLite can store
//
const COLUMN_CASTS: Record<string, string> = {
  'integer':           '',
  'smallint':          '',
  'boolean':           '',
  'text':              '',
  'character varying': '',
  'character':         '',
  'jsonb':             '::text'
}

export async function exportSnapshot(): Promise<ExportSnapshotResponse> {
  if (process.env.NEXT_PUBLIC_APPENV_ISDEV !== 'true') {
    return { ok: false, error: 'The snapshot export only runs locally' }
  }
  const database = process.env.POSTGRES_DATABASE_LOCATION ?? ''
  try {
    const data = await writeSnapshot(database)
    return { ok: true, data }
  } catch (err) {
    const error = 'Snapshot not written: ' + (err as Error).message
    write_logging({ lg_functionname: 'exportSnapshot', lg_caller: 'SnapshotExport', lg_msg: error, lg_severity: 'E' })
    return { ok: false, error }
  }
}

//----------------------------------------------------------------------------------
//  writeSnapshot — checks the columns, then reads and writes the tables one by one
//  Params:
//    database — the name of the database, for the result
//  Returns: what was written (see the main header); throws on any failed check, read or write
//----------------------------------------------------------------------------------
async function writeSnapshot(database: string): Promise<ExportSnapshotResult> {
  const selects = await fetchSelects()
  const players = await fetchPlayers()
  //
  //  gd_end_time is in seconds, UTC
  //
  const end_time_from = Date.parse(`${DEFAULT_DATE_FROM_Player}T00:00:00Z`) / 1000
  const params: QueryParam[] = [end_time_from, ...players]
  const exp_results_to = await fetchResultsTo(params)

  //
  //  turbopackIgnore: without it the build can't tell which folder this is and packs the whole
  //  project into the deployment. The export only runs locally, so nothing needs packing
  //
  const folderAbs = path.join(/*turbopackIgnore: true*/ process.cwd(), SNAPSHOT_EXPORT_FOLDER)
  await mkdir(folderAbs, { recursive: true })

  //
  //  The .db is built under a temporary name and renamed over the last one only when complete
  //
  const db_file_path = path.join(folderAbs, SNAPSHOT_EXPORT_DB_FILENAME)
  const db_temp_path = `${db_file_path}.tmp`
  const table_rows = await writeSnapshotDb({
    file_path: db_temp_path,
    exp_exported_at: new Date().toISOString(),
    exp_results_to,
    fetchRows: table => fetchTableRows(table, selects[table], params)
  })
  try {
    await rename(db_temp_path, db_file_path)
  } catch (err) {
    await rm(db_temp_path, { force: true })
    throw err
  }
  const { size: db_file_bytes } = await stat(db_file_path)
  const total_rows = Object.values(table_rows).reduce((total, count) => total + count, 0)

  const result = {
    database,
    players,
    date_from: DEFAULT_DATE_FROM_Player,
    db_file_path,
    db_file_bytes,
    exp_results_to,
    total_rows,
    table_rows
  }
  return result
}

//----------------------------------------------------------------------------------
//  fetchSelects — compares the exported tables with the live database, and lists what to read
//  Returns: each table's columns in order, some with a cast; throws naming the table and column
//           when they differ, or when a column's type is not in COLUMN_CASTS
//----------------------------------------------------------------------------------
async function fetchSelects(): Promise<Record<string, string[]>> {
  const columnsByTable = await snapshotColumns()
  const tableNames = Object.keys(columnsByTable)
  const liveRows = await fetchData(
    'information_schema.columns',
    `SELECT table_name, column_name, data_type
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN (${placeholders(tableNames)})
      ORDER BY table_name, ordinal_position`,
    tableNames
  )
  const selects: Record<string, string[]> = {}
  for (const [table, columns] of Object.entries(columnsByTable)) {
    const tableRows = liveRows.filter(row => row.table_name === table)
    checkColumns(table, columns, tableRows.map(row => String(row.column_name)))
    selects[table] = tableRows.map(({ column_name, data_type }) => {
      const cast = COLUMN_CASTS[String(data_type)]
      if (cast === undefined) throw new Error(`${table}.${column_name}: the export does not know the type ${data_type}`)
      const select = `${column_name}${cast}`
      return select
    })
  }
  return selects
}

//----------------------------------------------------------------------------------
//  fetchPlayers — the names of the exported players; the games store the name, not the id
//  Returns: pl_player for each of SNAPSHOT_EXPORT_PLIDS; throws when one is not found
//----------------------------------------------------------------------------------
async function fetchPlayers(): Promise<string[]> {
  const rows = await fetchData(
    'tpl_players',
    `SELECT pl_plid, pl_player FROM tpl_players WHERE pl_plid IN (${placeholders(SNAPSHOT_EXPORT_PLIDS)}) ORDER BY pl_plid`,
    SNAPSHOT_EXPORT_PLIDS
  )
  const missing = SNAPSHOT_EXPORT_PLIDS.filter(plid => !rows.some(row => row.pl_plid === plid))
  if (missing.length > 0) throw new Error(`tpl_players has no player with pl_plid ${missing.join(', ')}`)
  const players = rows.map(row => String(row.pl_player))
  return players
}

//----------------------------------------------------------------------------------
//  fetchResultsTo — the date (UTC) of the newest exported game
//  Params:
//    params — the oldest gd_end_time, then the players' names
//  Returns: the date as YYYY-MM-DD; throws when the read fails or there are no games
//----------------------------------------------------------------------------------
async function fetchResultsTo(params: QueryParam[]): Promise<string> {
  const rows = await fetchData(
    'tgd_gamesdecon',
    `SELECT MAX(gd_end_time) AS gd_end_time FROM tgd_gamesdecon WHERE ${gamesWhere(params)}`,
    params
  )
  const gd_end_time = rows[0]?.gd_end_time
  if (!gd_end_time) throw new Error(`tgd_gamesdecon has no games for the exported players from ${DEFAULT_DATE_FROM_Player}`)
  const exp_results_to = new Date(Number(gd_end_time) * 1000).toISOString().slice(0, 10)
  return exp_results_to
}

//----------------------------------------------------------------------------------
//  gamesWhere — the condition that picks the exported games
//  Params:
//    params — the oldest gd_end_time, then the players' names
//  Returns: the condition, $1 being the time and $2 on the players
//----------------------------------------------------------------------------------
function gamesWhere(params: QueryParam[]): string {
  const playerList = params.slice(1).map((_, index) => `$${index + 2}`).join(', ')
  const where = `gd_end_time >= $1 AND gd_player IN (${playerList})`
  return where
}

//----------------------------------------------------------------------------------
//  fetchTableRows — one table's exported rows
//  Params:
//    table  — the table to read
//    select — its columns, some with a cast
//    params — the oldest gd_end_time, then the players' names
//  Returns: the rows as arrays in column order; throws when the read fails
//----------------------------------------------------------------------------------
async function fetchTableRows(table: string, select: string[], params: QueryParam[]): Promise<unknown[][]> {
  const query = tableQuery(table, select.join(', '), gamesWhere(params))
  const dataRows = await fetchData(table, query, params)
  //
  //  A cast keeps the column's own name in the result row, so only the text after :: goes
  //
  const names = select.map(column => column.split('::')[0])
  const rows = dataRows.map(row => names.map(name => row[name]))
  return rows
}

//----------------------------------------------------------------------------------
//  tableQuery — the SQL that reads one table's exported rows
//  Params:
//    table  — the table
//    select — its column list
//    where  — the condition that picks the exported games
//  Returns: the SQL; throws for a table with no rule
//----------------------------------------------------------------------------------
function tableQuery(table: string, select: string, where: string): string {
  const games = `games AS MATERIALIZED (SELECT gd_gdid FROM tgd_gamesdecon WHERE ${where})`
  //
  //  Joins and UNION, not IN ... OR ...: that took minutes on prod instead of seconds
  //
  const positions = `${games},
    positions AS MATERIALIZED (
      SELECT pos_id AS id FROM tpos_positions JOIN (
        SELECT gam_pos_id AS move_pos_id FROM tgam_game_positions JOIN games ON gam_gdid = gd_gdid
        UNION
        SELECT gam_resulting_pos_id FROM tgam_game_positions JOIN games ON gam_gdid = gd_gdid
      ) moves ON pos_id = move_pos_id
      UNION
      SELECT pos_id FROM tpos_positions JOIN tgev_game_evals ON pos_fen = gev_fen_after JOIN games ON gev_gdid = gd_gdid
    )`
  const queries: Record<string, string> = {
    tgd_gamesdecon:       `SELECT ${select} FROM tgd_gamesdecon WHERE ${where}`,
    tgam_game_positions:  `WITH ${games} SELECT ${select} FROM tgam_game_positions JOIN games ON gam_gdid = gd_gdid`,
    tgev_game_evals:      `WITH ${games} SELECT ${select} FROM tgev_game_evals JOIN games ON gev_gdid = gd_gdid`,
    tpos_positions:       `WITH ${positions} SELECT ${select} FROM tpos_positions JOIN positions ON pos_id = id`,
    tpose_positions_eval: `WITH ${positions} SELECT ${select} FROM tpose_positions_eval JOIN positions ON pose_pos_id = id`
  }
  const query = queries[table]
  if (query === undefined) throw new Error(`${table}: no rule for which rows to export`)
  return query
}

//----------------------------------------------------------------------------------
//  placeholders — "$1, $2, ..." for a list of query values
//  Params:
//    values — the values
//  Returns: the placeholders
//----------------------------------------------------------------------------------
function placeholders(values: QueryParam[]): string {
  const list = values.map((_, index) => `$${index + 1}`).join(', ')
  return list
}

//----------------------------------------------------------------------------------
//  fetchData — runs one uncached, unlogged read
//  Params:
//    table  — the table the query is about
//    query  — the SQL
//    params — its values
//  Returns: the rows; throws when the read fails
//----------------------------------------------------------------------------------
async function fetchData(table: string, query: string, params: QueryParam[]): Promise<Record<string, unknown>[]> {
  const result = await table_query({ caller: 'exportSnapshot', table, query, params, skipCache: true, noLog: true })
  if (!result.ok) throw new Error(result.error ?? 'read failed')
  const rows = (result.data ?? []) as Record<string, unknown>[]
  return rows
}
