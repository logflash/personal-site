import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import mdx from '@mdx-js/rollup'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Inlined into a <style> tag in production (removes the only render-blocking
// request); dev uses a normal stylesheet link so CSS edits stay live.
const firstPaintAssets = new Map([
  [
    '../assets/avatar-160.webp?inline',
    `data:image/webp;base64,${readFileSync(
      new URL('./src/assets/avatar-160.webp', import.meta.url),
    ).toString('base64')}`,
  ],
])

// global.css is the ordered entry point for both environments. Reading the
// imports here preserves public font URLs and avoids a second CSS request.
const stylesheet = new URL('./src/styles/global.css', import.meta.url)
let inlineCss = readFileSync(stylesheet, 'utf8')
  .replace(/@import ['"]([^'"]+)['"];/g, (_, path) =>
    readFileSync(new URL(path, stylesheet), 'utf8'),
  )
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')

for (const [assetPath, dataUrl] of firstPaintAssets) {
  inlineCss = inlineCss.replaceAll(assetPath, dataUrl)
}

export default defineConfig({
  // MDX stays a build-time concern: its output passes through the same React
  // and TanStack Start SSR pipeline as the handwritten TSX components.
  plugins: [
    {
      name: 'local-static-routes',
      configureServer(server) {
        // Preview the built deck at the same URL as production, without a
        // second dev server or sending Slidev assets through the React router.
        server.middlewares.use(async (req, res, next) => {
          const { pathname, search } = new URL(req.url ?? '/', 'http://localhost')
          const shortcut = /^\/(slides|mmsleep|llm-arch)\/?$/.exec(pathname)
          if (shortcut) {
            const target = shortcut[1] === 'slides' ? '/' : `/slides/${shortcut[1]}`
            res.writeHead(307, { location: target + search })
            return res.end()
          }
          if (!pathname.startsWith('/slides/')) return next()
          const [, , deck, ...parts] = pathname.split('/')
          if (deck !== 'mmsleep' && deck !== 'llm-arch') return next()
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
          if (pathname === '/headshot.png' || pathname === '/preprints/cgm_clf.pdf') {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow')
          }
          if (pathname === '/headshot.png') {
            res.setHeader('Content-Disposition', 'inline; filename="headshot.png"')
          }
          next()
        })
      },
    },
    tanstackStart(),
    mdx(),
    viteReact(),
  ],
  define: {
    __INLINE_CSS__: JSON.stringify(inlineCss),
  },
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
