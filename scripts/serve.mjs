// Minimal local production server: serves dist/client statics and hands
// everything else to the built TanStack Start fetch handler. Deployment
// platforms (e.g. Vercel) provide their own equivalent of this wrapper.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

const PORT = process.env.PORT ?? 3000
const previewHost = process.env.PREVIEW_HOST
const origin = `http://${previewHost ?? 'localhost'}:${PORT}`
const CLIENT_DIR = resolve('dist/client')
const MIME = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.html': 'text/html',
}

const { default: handler } = await import('../dist/server/server.js')

const COMPRESSIBLE = new Set(['.js', '.css', '.html', '.json', '.xml', '.txt', ''])

function send(req, res, status, headers, body) {
  const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')
  const ext = headers['content-type']?.startsWith('text/html')
    ? ''
    : extname(new URL(`http://x${req.url}`).pathname)
  if (acceptsGzip && body.length > 1024 && COMPRESSIBLE.has(ext)) {
    body = gzipSync(body)
    headers['content-encoding'] = 'gzip'
  }
  res.writeHead(status, headers)
  res.end(body)
}

createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(req.url.split('?')[0])
    const shortcut = /^\/(slides|mmsleep|llm-arch)\/?$/.exec(pathname)
    if (shortcut) {
      const target = shortcut[1] === 'slides' ? '/projects/slideshows' : `/slides/${shortcut[1]}`
      res.writeHead(307, { location: target + new URL(req.url, 'http://localhost').search })
      return res.end()
    }
    const deck = /^\/slides\/(mmsleep|llm-arch|template)(?:\/|$)/.test(pathname)
    const asset =
      deck && /^\/slides\/[^/]+\/?$/.test(pathname) ? `${pathname}/index.html` : pathname
    const filePath = resolve(CLIENT_DIR, `.${asset}`)
    const isClientAsset = filePath.startsWith(`${CLIENT_DIR}${sep}`)
    if (pathname !== '/' && isClientAsset && existsSync(filePath)) {
      const data = await readFile(filePath).catch(() => null)
      if (data) {
        send(
          req,
          res,
          200,
          {
            'content-type': MIME[extname(filePath)] ?? 'application/octet-stream',
            ...(pathname.startsWith('/assets/') && {
              'cross-origin-embedder-policy': 'require-corp',
            }),
            ...((deck ||
              pathname === '/headshot.png' ||
              pathname.startsWith('/gt-contributions/slides/')) && {
              'x-robots-tag': 'noindex, nofollow',
            }),
          },
          data,
        )
        return
      }
    }
    const request = new Request(origin + req.url, {
      method: req.method,
      headers: req.headers,
    })
    const response = await handler.fetch(request)
    const headers = Object.fromEntries(response.headers)
    if (previewHost) {
      // The local HTTP preview has no TLS listener for upgraded asset requests.
      delete headers['strict-transport-security']
      if (headers['content-security-policy']) {
        headers['content-security-policy'] = headers['content-security-policy']
          .split(';')
          .filter((directive) => directive.trim() !== 'upgrade-insecure-requests')
          .join(';')
      }
    }
    send(req, res, response.status, headers, Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    res.writeHead(500)
    res.end(String(error))
  }
}).listen(Number(PORT), previewHost, () => console.log(`serving production build on ${origin}`))
