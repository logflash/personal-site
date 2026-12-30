import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { setResponseHeaders } from '@tanstack/react-start/server'
import { emeraldHtml } from './lib/emerald'
import {
  createCspNonce,
  createSecurityHeaders,
  getRequestRejection,
  isTrustedMutationRequest,
} from './lib/security'

const securityMiddleware = createMiddleware().server(async ({ request, next }) => {
  const nonce = createCspNonce()
  const securityHeaders = createSecurityHeaders(nonce, import.meta.env.DEV)
  const rejection = getRequestRejection(request)

  if (rejection) {
    return new Response(rejection.message, {
      status: rejection.status,
      headers: { ...securityHeaders, ...rejection.headers },
    })
  }

  if (!isTrustedMutationRequest(request)) {
    return new Response('Cross-origin state-changing requests are not allowed.', {
      status: 403,
      headers: securityHeaders,
    })
  }

  const pathname = new URL(request.url).pathname
  // Only missing build assets reach SSR. Never redirect them to a locale.
  if (pathname.startsWith('/assets/')) {
    return new Response(null, {
      status: 404,
      headers: { ...securityHeaders, 'Cache-Control': 'no-store' },
    })
  }

  // Keep the unlisted shortcut out of page markup and the client route manifest.
  if (pathname === '/emerald' || pathname === '/emerald/') {
    return new Response(emeraldHtml(nonce), {
      headers: {
        ...securityHeaders,
        'Content-Type': 'text/html; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      },
    })
  }

  if (pathname === '/photo' || pathname === '/photo/') {
    return new Response(null, {
      status: 307,
      headers: {
        ...securityHeaders,
        Location: '/headshot.png',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      },
    })
  }

  if (pathname === '/zoom' || pathname === '/zoom/') {
    return new Response(null, {
      status: 307,
      headers: {
        ...securityHeaders,
        Location: 'https://mit.zoom.us/j/9746406124',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      },
    })
  }

  if (pathname === '/repo' || pathname === '/repo/') {
    return new Response(null, {
      status: 307,
      headers: {
        ...securityHeaders,
        Location: 'https://github.com/logflash/personal-site',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      },
    })
  }

  setResponseHeaders(new Headers(securityHeaders))

  return next({ context: { cspNonce: nonce } })
})

// A custom Start entry replaces the default server-function origin check.
const serverFnCsrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' })

export const startInstance = createStart(() => ({
  requestMiddleware: [securityMiddleware, serverFnCsrf],
}))
