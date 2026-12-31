'use client'

//==============================================================================================
//  1) DESCRIPTION
//    SnapshotExport — /owner "Snapshot Export" tab: a Help popover and an Export button that
//    writes the phone app's data file (exportSnapshot), then shows the database and players it
//    came from, where the file is, its size and the rows per table, or the error.
//
//  2) NOTES
//    Copied from rs7-bridge-tracker's SnapshotExport.tsx — keep the two parallel. Different here:
//    one file (no JSON), and the players are shown.
//
//  3) CHANGE HISTORY
//    2027-01-01 — new
//==============================================================================================

import { useState } from 'react'
import MyBox from 'rs7-shared/MyBox'
import { MyButton } from 'rs7-shared/MyButton'
import { HelpItem, MyHelp } from 'rs7-shared/MyHelp'
import { exportSnapshot, type ExportSnapshotResult } from '@/src/lib/actions/exportSnapshot'
import {
  DEFAULT_DATE_FROM_Player, SNAPSHOT_EXPORT_DB_FILENAME, SNAPSHOT_EXPORT_FOLDER, SNAPSHOT_EXPORT_SCHEMA
} from '@/src/lib/constants'

const HELP_ITEMS: HelpItem[] = [
  {
    heading: 'What it does',
    body: `Copies the exported players' games from ${DEFAULT_DATE_FROM_Player} on, with their moves, analysis and positions, into one SQLite .db file that the phone app uses as its database. Tables: ${SNAPSHOT_EXPORT_SCHEMA.map(({ table }) => table).join(', ')}.`
  },
  {
    heading: 'Where the file goes',
    body: `${SNAPSHOT_EXPORT_DB_FILENAME}, in this project's ${SNAPSHOT_EXPORT_FOLDER} folder (not in git), replacing the last one. The full path is shown after the export. Upload it to R2 by hand.`
  },
  {
    heading: 'Which database',
    body: 'The one this server is running against, named in the result.'
  },
  {
    heading: 'When to run it',
    body: 'When no sync, pipeline step or nightly cron job is running: the tables are read one after another, so a change part-way could make the export fail its position check.'
  }
]

export default function SnapshotExport() {
  const [exporting, setExporting] = useState<boolean>(false)
  const [exportResult, setExportResult] = useState<ExportSnapshotResult | null>(null)
  const [error, setError] = useState<string>('')

  const buttonLabel = exporting ? 'Exporting...' : 'Export'
  const players = (exportResult?.players ?? []).join(', ')
  const megabytes = ((exportResult?.db_file_bytes ?? 0) / 1_000_000).toFixed(1)
  const totalRows = (exportResult?.total_rows ?? 0).toLocaleString()
  const tableRows = Object.entries(exportResult?.table_rows ?? {}).map(([table, count]) => ({
    table,
    count: count.toLocaleString()
  }))

  return (
    <div className='p-6 md:p-8 space-y-4 text-sm'>
      <div className='flex items-center gap-2'>
        <MyHelp items={HELP_ITEMS} title='Snapshot Export Help' label='Help' />
        <MyButton onClick={handleExport} disabled={exporting}>
          {buttonLabel}
        </MyButton>
      </div>

      {error && <p className='text-red-600'>{error}</p>}

      {exportResult && (
        <MyBox title='Export result' collapsible>
          <div className='space-y-2 text-green-700'>
            <p>Database: {exportResult.database}</p>
            <p>Players: {players}</p>
            <p>
              File: <span className='font-mono select-text'>{exportResult.db_file_path}</span> ({megabytes} MB)
            </p>
            <p>Games: {exportResult.date_from} to {exportResult.exp_results_to}</p>
            <table className='text-left'>
              <thead>
                <tr>
                  <th className='pr-4'>Table</th>
                  <th className='text-right'>Rows</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map(row => (
                  <tr key={row.table}>
                    <td className='pr-4'>{row.table}</td>
                    <td className='text-right'>{row.count}</td>
                  </tr>
                ))}
                <tr className='font-bold'>
                  <td className='pr-4'>Total</td>
                  <td className='text-right'>{totalRows}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </MyBox>
      )}
    </div>
  )

  //----------------------------------------------------------------------------------------------
  //  handleExport — writes the file on the server and shows the result or the error
  //----------------------------------------------------------------------------------------------
  async function handleExport() {
    setExporting(true)
    setExportResult(null)
    setError('')
    try {
      const result = await exportSnapshot()
      if (result.ok) setExportResult(result.data)
      else setError(result.error)
    } catch (err) {
      setError(String(err))
    }
    setExporting(false)
  }
}
