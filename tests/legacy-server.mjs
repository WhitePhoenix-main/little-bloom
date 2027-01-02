import { basename } from 'node:path'
import { createServer as viteServer, preview as vitePreview } from 'vite'

// Imported only by classic QA and capture scripts. The production dev server,
// index.html and Vite config never consult a flag, a URL or a saved profile.
export const classicDist = 'qa/lb10/classic-dist'
export const classicEntry = 'classic.html'

export function classicData() {
  return {
    name: 'classic-client-data',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/BALANCE.json')) return
      const data = JSON.parse(code)
      delete data.bloom
      return JSON.stringify(data)
    },
  }
}

export function createServer(options = {}) {
  const entry = {
    name: 'classic-test-entry',
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        request.url = request.url.replace(/^\/(?:index\.html)?(?=\?|$)/, '/' + classicEntry)
        next()
      })
    },
  }
  return viteServer({
    cacheDir: 'node_modules/.vite-classic-' + basename(process.argv[1], '.mjs'),
    ...options,
    optimizeDeps: { entries: [classicEntry], ...options.optimizeDeps },
    plugins: [entry, classicData(), ...(options.plugins ?? [])],
  })
}

export function preview(options) {
  return vitePreview({ ...options, build: { outDir: classicDist + '/pages' } })
}
