//==============================================================================================
//  1) DESCRIPTION
//    writeSnapshotDb — writes the exported tables to a new SQLite file with the phone app's own
//    schema (SNAPSHOT_EXPORT_SCHEMA), so the app can use it as its database.
//
//    Parameters:
//      file_path       — the file to write; one left there by a failed run is deleted first
//      exp_exported_at — when the export ran, ISO UTC
//      exp_results_to  — the newest game date in the export
//      fetchRows       — reads one table's rows, values in column order
//
//    Returns:
//      the rows written per table; throws on any failure, after deleting the unfinished file
//
//  2) NOTES
//    Has no 'use server', so it can't be called from a browser: only exportSnapshot.ts calls it,
//    with a temporary name that it renames once the file is complete.
//    node:sqlite is loaded inside the functions, so nothing loads it on Vercel.
//    user_version is the number of schema steps: the app (its syncDatabase.ts) refuses a file with
//    any other number, and adds its own record of the steps (xsp_schemasteps) itself.
//    Fails if a move or an evaluation points to a position that is not in the file.
//    texp_export (one row about the export) is not in the database.
//    Copied from rs7-bridge-tracker's writeSnapshotDb.ts. Different here: the schema is the app's
//    own SQL and not STRICT, because the app also writes to the file; tables are read and written
//    one at a time.
//
//  3) CHANGE HISTORY
//    2027-01-01 — new
//==============================================================================================

import { rm } from 'node:fs/promises'
import type { DatabaseSync } from 'node:sqlite'
import { SNAPSHOT_EXPORT_DB_VERSION, SNAPSHOT_EXPORT_SCHEMA } from '@/src/lib/constants'

type WriteSnapshotDbParams = {
  file_path:       string
  exp_exported_at: string
  exp_results_to:  string
  fetchRows:       (table: string) => Promise<unknown[][]>
}

//
//  The columns that hold a position's pos_id; empty is allowed
//
const POSITION_COLUMNS = [
  { table: 'tgam_game_positions', column: 'gam_pos_id' },
  { table: 'tgam_game_positions', column: 'gam_resulting_pos_id' },
  { table: 'tpose_positions_eval', column: 'pose_pos_id' }
]

export async function writeSnapshotDb({ file_path, exp_exported_at, exp_results_to, fetchRows }: WriteSnapshotDbParams): Promise<Record<string, number>> {
  await rm(file_path, { force: true })
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(file_path)
  const table_rows: Record<string, number> = {}
  try {
    //
    //  DELETE keeps everything in the one file, with no -wal file beside it
    //
    db.exec('PRAGMA journal_mode = DELETE')
    db.exec(`PRAGMA user_version = ${SNAPSHOT_EXPORT_SCHEMA.length}`)
    db.exec('BEGIN')
    db.exec('CREATE TABLE texp_export (exp_version INTEGER, exp_exported_at TEXT, exp_results_to TEXT)')
    insertRows(db, 'texp_export', [[SNAPSHOT_EXPORT_DB_VERSION, exp_exported_at, exp_results_to]])
    for (const { table, sql } of SNAPSHOT_EXPORT_SCHEMA) {
      db.exec(sql)
      const rows = await fetchRows(table)
      insertRows(db, table, rows)
      table_rows[table] = countRows(db, table)
      if (table_rows[table] !== rows.length) {
        throw new Error(`${table}: ${rows.length} rows read but ${table_rows[table]} written`)
      }
    }
    checkPositions(db)
    db.exec('COMMIT')
    db.exec('VACUUM')
    db.close()
  } catch (err) {
    if (db.isOpen) db.close()
    await rm(file_path, { force: true })
    throw err
  }
  return table_rows
}

//----------------------------------------------------------------------------------
//  insertRows — inserts rows into one table with a prepared statement
//  Params:
//    db    — the open file
//    table — the table, already created
//    rows  — its rows, values in column order; true/false is stored as 1/0
//----------------------------------------------------------------------------------
function insertRows(db: DatabaseSync, table: string, rows: unknown[][]): void {
  if (rows.length === 0) return
  const placeholders = rows[0].map(() => '?').join(', ')
  const insert = db.prepare(`INSERT INTO ${table} VALUES (${placeholders})`)
  for (const row of rows) {
    const values = row.map(value => (typeof value === 'boolean' ? Number(value) : value)) as (string | number | null)[]
    insert.run(...values)
  }
}

//----------------------------------------------------------------------------------
//  countRows — the number of rows one table holds in the file
//  Params:
//    db     — the open file
//    source — the table, with a WHERE clause to count only some of its rows
//  Returns: the count
//----------------------------------------------------------------------------------
function countRows(db: DatabaseSync, source: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS row_count FROM ${source}`).get()
  const row_count = Number(row?.row_count)
  return row_count
}

//----------------------------------------------------------------------------------
//  checkPositions — checks every position a move or an evaluation points to is in the file;
//  throws naming the column and how many are missing
//  Params:
//    db — the open file, all tables filled
//----------------------------------------------------------------------------------
function checkPositions(db: DatabaseSync): void {
  for (const { table, column } of POSITION_COLUMNS) {
    const missing = countRows(
      db,
      `${table} WHERE ${column} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tpos_positions WHERE pos_id = ${column})`
    )
    if (missing > 0) throw new Error(`${table}.${column}: ${missing} rows point to a position that is not in tpos_positions`)
  }
}

//----------------------------------------------------------------------------------
//  snapshotColumns — the columns of each exported table, from the app's schema
//  Returns: the column names in order, by table
//----------------------------------------------------------------------------------
export async function snapshotColumns(): Promise<Record<string, string[]>> {
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(':memory:')
  const columns: Record<string, string[]> = {}
  for (const { table, sql } of SNAPSHOT_EXPORT_SCHEMA) {
    db.exec(sql)
    columns[table] = db.prepare('SELECT name FROM pragma_table_info(?) ORDER BY cid').all(table).map(row => String(row.name))
  }
  db.close()
  return columns
}

//----------------------------------------------------------------------------------
//  checkColumns — compares one table's columns and their order with the live database; throws
//  naming the table and the first column that differs
//  Params:
//    table         — the table
//    columns       — its columns in the app's schema, in order
//    columns_live  — its columns in the live database, in order
//----------------------------------------------------------------------------------
export function checkColumns(table: string, columns: string[], columns_live: string[]): void {
  if (columns_live.length === 0) throw new Error(`${table} is not in the live database`)
  const count = Math.max(columns.length, columns_live.length)
  for (let index = 0; index < count; index++) {
    const name = columns[index]
    const name_live = columns_live[index]
    if (name !== name_live) {
      throw new Error(`${table}: column ${index + 1} is ${name ?? 'missing'} in the app's schema but ${name_live ?? 'missing'} in the live database`)
    }
  }
}
