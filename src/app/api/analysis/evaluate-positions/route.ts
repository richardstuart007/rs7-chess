//==================================================================================================
//  1) DESCRIPTION
//    GET /api/analysis/evaluate-positions — pipeline UI route wrapper for enrichPositionsStockfish.
//
//    Parameters (query string):
//      limit  — max positions to process this run (default DEFAULT_BATCH_SIZE_Player)
//      depth  — Stockfish search depth (default STOCKFISH_DEPTH)
//      newRun — 'true' to allocate a new pipeline run id instead of joining the current one
//      engine — 'native' / 'wasm' (optional); native is honoured only in dev with the binary
//               present, and is the dev default when omitted; production (crons) always runs WASM
//
//    Returns: JSON { ok, ...result } — result includes engine (the one used) and engineNote
//
//  3) CHANGE HISTORY
//    2026-12-23 — new optional engine param (dev-only native / WASM switch); engine returned
//==================================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { write_logging } from 'rs7-shared/write_logging'
import { enrichPositionsStockfish } from '@/src/lib/analysis/enrichPositionsStockfish'
import { DEFAULT_BATCH_SIZE_Player, STOCKFISH_DEPTH } from '@/src/lib/constants'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const limit    = Number(searchParams.get('limit')  ?? String(DEFAULT_BATCH_SIZE_Player))
  const depth    = Number(searchParams.get('depth')  ?? String(STOCKFISH_DEPTH))
  const forceNewRun = searchParams.get('newRun') === 'true'
  const engine   = searchParams.get('engine') ?? undefined

  try {
    const result = await enrichPositionsStockfish({ limit, depth, forceNewRun, engine })
    const response = NextResponse.json({ ok: true, ...result })
    return response
  } catch (err: any) {
    console.error('evaluate-positions route error', err)
    await write_logging({
      lg_functionname: 'api/analysis/evaluate-positions',
      lg_caller: 'api/analysis/evaluate-positions',
      lg_msg: 'evaluate-positions route error: ' + (err as Error).message,
      lg_severity: 'E'
    })
    const response = NextResponse.json({ ok: false, error: err?.message ?? 'Unknown error' }, { status: 500 })
    return response
  }
}
