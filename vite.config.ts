import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'

import { handleTmdbRequest } from './api/tmdb'
import {
  handleDiscoverGenreRequest,
  handleDiscoverHomeRequest,
} from './api/discover'

function setProcessEnvFromVite(name: string, value: string | undefined) {
  if (!process.env[name] && value) {
    process.env[name] = value
  }
}

function toWebRequest(req: IncomingMessage): Request {
  const host = req.headers.host || 'localhost:5173'
  const url = new URL(req.url || '/', `http://${host}`)
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) headers.set(key, value.join(', '))
    else if (value !== undefined) headers.set(key, value)
  }
  return new Request(url, {
    method: req.method || 'GET',
    headers,
  })
}

function createDevApi(
  pathname: string,
  handler: (request: Request) => Promise<Response>,
): Plugin {
  return {
    name: `lobby-dev-api-${pathname}`,
    configureServer(server: ViteDevServer) {
      server.middlewares.use(
        pathname,
        async (req: IncomingMessage, res: ServerResponse) => {
          try {
            const response = await handler(toWebRequest(req))
            res.statusCode = response.status
            response.headers.forEach((value, key) => {
              res.setHeader(key, value)
            })
            res.end(await response.text())
          } catch (error) {
            console.error(`Local API route failed: ${pathname}`, error)
            if (!res.headersSent) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json')
            }
            res.end(JSON.stringify({ error: 'Local API route failed.' }))
          }
        },
      )
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  setProcessEnvFromVite('TMDB_API_KEY', env.TMDB_API_KEY || env.VITE_TMDB_API_KEY)
  setProcessEnvFromVite('TMDB_BASE_URL', env.TMDB_BASE_URL || env.VITE_TMDB_BASE_URL)
  for (const name of [
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
    'API_RATE_LIMIT_PER_MINUTE',
    'SEARCH_RATE_LIMIT_PER_MINUTE',
    'DISCOVER_RATE_LIMIT_PER_MINUTE',
    'TMDB_GLOBAL_BUDGET_PER_MINUTE',
    'TMDB_CIRCUIT_BREAKER_SECONDS',
  ]) {
    setProcessEnvFromVite(name, env[name])
  }

  return {
    plugins: [
      vue(),
      tailwindcss(),
      createDevApi('/api/tmdb', handleTmdbRequest),
      createDevApi('/api/discover/home', handleDiscoverHomeRequest),
      createDevApi('/api/discover/genre', handleDiscoverGenreRequest),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      chunkSizeWarningLimit: 600,
    },
  }
})
