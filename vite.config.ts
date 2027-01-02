import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import mdx from '@mdx-js/rollup'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath, type Plugin } from 'vite'

// Applying one patch updates several locale files and the shared hash index.
// Refresh loader data and the React translation provider together.
function catalogReload(): Plugin {
  let pending: ReturnType<typeof setTimeout> | undefined
  return {
    name: 'catalog-reload',
    apply: 'serve',
    hotUpdate({ file, server }) {
      if (this.environment.name !== 'client') return
      const path = normalizePath(file)
      const root = server.config.root
      if (
        path !== `${root}/src/generated/translationHashes.ts` &&
        !(path.startsWith(`${root}/src/_gt/`) && path.endsWith('.json'))
      )
        return
      clearTimeout(pending)
      pending = setTimeout(() => this.environment.hot.send({ type: 'full-reload' }), 100)
      return []
    },
    closeBundle() {
      clearTimeout(pending)
    },
  }
}

export default defineConfig({
  // MDX stays a build-time concern: its output passes through the same React
  // and TanStack Start SSR pipeline as the handwritten TSX components.
  plugins: [
    catalogReload(),
    {
      name: 'local-static-routes',
      configureServer(server) {
        // Preview the built deck at the same URL as production, without a
        // second dev server or sending Slidev assets through the React router.
        server.middlewares.use(async (req, res, next) => {
          const { pathname, search } = new URL(req.url ?? '/', 'http://localhost')
          if (pathname === '/slides' || pathname === '/slides/') {
            res.writeHead(307, { location: '/projects/slideshows' + search })
            return res.end()
          }
          const shortcut = /^\/(mmsleep|llm-arch)\/?$/.exec(pathname)
          if (shortcut) {
            const target = `/slides/${shortcut[1]}`
            res.writeHead(307, { location: target + search })
            return res.end()
          }
          if (!pathname.startsWith('/slides/')) return next()
          const [, , deck, ...parts] = pathname.split('/')
          if (deck !== 'mmsleep' && deck !== 'llm-arch' && deck !== 'template') return next()
          const root = resolve('dist/client/slides', deck)
          const relative = parts.join('/') || 'index.html'
          const file = resolve(root, relative)
          if (!file.startsWith(root + sep)) {
            res.statusCode = 404
            return res.end()
          }
          const data = await readFile(file).catch(() => null)
          res.setHeader('X-Robots-Tag', 'noindex, nofollow')
          if (!data) {
            res.statusCode = 404
            return res.end(
              `Build the presentation with: corepack pnpm --filter ${deck}-slides build`,
            )
          }
          const types: Record<string, string> = {
            '.html': 'text/html',
            '.js': 'text/javascript',
            '.css': 'text/css',
            '.json': 'application/json',
            '.svg': 'image/svg+xml',
            '.png': 'image/png',
            '.woff': 'font/woff',
            '.woff2': 'font/woff2',
            '.ttf': 'font/ttf',
          }
          res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream')
          res.end(data)
        })
        // Mirror Vercel headers for public assets that bypass application middleware.
        server.middlewares.use((req, res, next) => {
          const { pathname } = new URL(req.url ?? '/', 'http://localhost')
          if (pathname.endsWith('.worker.ts')) {
            res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
          }
          if (pathname.startsWith('/gt-contributions/slides/')) {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow')
          }
          if (pathname === '/headshot.png') {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow')
            res.setHeader('Content-Disposition', 'inline; filename="headshot.png"')
          }
          next()
        })
      },
    },
    tanstackStart({ server: { build: { inlineCss: true } } }),
    mdx(),
    viteReact(),
  ],
  // The outline fallback loads its compiler dependencies inside a module
  // worker. ES output permits those lazy chunks and keeps them out of the page.
  worker: { format: 'es' },
  // Resolve the vendored packages' TypeScript directly so local changes
  // participate in Vite HMR and a clean checkout does not require committed dist.
  resolve: {
    alias: [
      {
        find: /^glyphflux$/,
        replacement: fileURLToPath(new URL('./repos/glyphflux/src/index.ts', import.meta.url)),
      },
      {
        find: /^gt-rrweb\/replay$/,
        replacement: fileURLToPath(new URL('./repos/gt-rrweb/src/replay.ts', import.meta.url)),
      },
      {
        find: /^gt-rrweb\/harvest$/,
        replacement: fileURLToPath(new URL('./repos/gt-rrweb/src/harvest.ts', import.meta.url)),
      },
      {
        find: /^gt-rrweb$/,
        replacement: fileURLToPath(new URL('./repos/gt-rrweb/src/index.ts', import.meta.url)),
      },
    ],
  },
})
