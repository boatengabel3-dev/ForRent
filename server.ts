import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import express from 'express'
import { aiRouter } from './server/aiRoutes'
import { paystackRouter } from './server/paystackRoutes'
import { attachLiveWebSockets } from './server/wsLive'

// Load .env and .env.local cleanly in Node if present without failing when absent
function loadLocalEnv() {
  for (const filename of ['.env', '.env.local']) {
    const filePath = path.resolve(process.cwd(), filename)
    if (!fs.existsSync(filePath)) continue
    try {
      const content = fs.readFileSync(filePath, 'utf8')
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        const eq = trimmed.indexOf('=')
        if (eq <= 0) continue
        const key = trimmed.slice(0, eq).trim()
        let val = trimmed.slice(eq + 1).trim()
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1)
        }
        if (!(key in process.env)) {
          process.env[key] = val
        }
      }
    } catch {
      // ignore env read errors
    }
  }
}

loadLocalEnv()

async function startServer() {
  const app = express()
  const PORT = Number(process.env.PORT) || 3000
  const isProd = process.env.NODE_ENV === 'production'

  app.set('trust proxy', 1)
  app.use(
    express.json({
      limit: '18mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf
      },
    }),
  )

  // Server-side AI, Paystack fallback, grounding, translation, transcription, and admin telemetry routes
  app.use('/api/paystack', paystackRouter)
  app.use('/api', aiRouter)

  const server = http.createServer(app)
  attachLiveWebSockets(server)

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else {
    const distDir = path.resolve(process.cwd(), 'dist')
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (/\.(html|webmanifest)$/i.test(filePath) || /[\\/](sw|registerSW)\.js$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          }
        },
      }),
    )
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next()
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
      res.sendFile(path.join(distDir, 'index.html'))
    })
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ForRent server listening on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`)
  })
}

startServer().catch((err) => {
  console.error('Failed to start ForRent server:', err)
  process.exit(1)
})
