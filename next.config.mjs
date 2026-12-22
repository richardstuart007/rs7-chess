/** @type {import('next').NextConfig} */
const config = {
  transpilePackages: ['rs7-shared'],
  serverExternalPackages: ['stockfish'],
  outputFileTracingExcludes: {
    '/api/analysis/**': [
      'node_modules/stockfish/bin/stockfish-19.wasm',
      'node_modules/stockfish/bin/stockfish-19.js',
      'node_modules/stockfish/bin/stockfish-19-single.wasm',
      'node_modules/stockfish/bin/stockfish-19-single.js',
      'node_modules/stockfish/bin/stockfish-19-lite.wasm',
      'node_modules/stockfish/bin/stockfish-19-lite.js',
      'node_modules/stockfish/bin/stockfish-19-asm.js'
    ]
  },
  logging: {
    fetches: { fullUrl: false }
  }
}

export default config
