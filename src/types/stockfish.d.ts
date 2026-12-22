declare module 'stockfish' {
  interface StockfishEngine {
    processCommand: (cmd: string) => void
    listener?: (line: string) => void
  }
  function initEngine(enginePath?: string): StockfishEngine
  export default initEngine
}
