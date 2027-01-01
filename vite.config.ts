import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function folioLocalApiPlugin(): Plugin {
  return {
    name: 'folio-local-api',
    configureServer(server) {
      const hydrateServerEnv = () => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        for (const [key, value] of Object.entries(env)) {
          if (!process.env[key] && value) {
            process.env[key] = value
          }
        }
      }

      hydrateServerEnv()

      server.middlewares.use('/api/chat', async (req, res, next) => {
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) {
          next()
          return
        }

        hydrateServerEnv()

        try {
          const mod = await server.ssrLoadModule('/api/chat.ts')
          if (typeof mod.default !== 'function') {
            next()
            return
          }
          await mod.default(req, res)
        } catch (err) {
          server.ssrFixStacktrace(err as Error)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(
            JSON.stringify({
              error: 'Local /api/chat dev handler failed.',
            })
          )
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), folioLocalApiPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
