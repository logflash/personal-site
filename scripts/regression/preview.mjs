// WebKit upgrades even loopback HTTP subresources, but the local production
// preview only speaks HTTP. Keep every other CSP directive under test.
const loopback = /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/
export function previewHeaders(response) {
  const headers = response.headers()
  const csp = 'content-security-policy'
  if (headers[csp] && loopback.test(response.url())) {
    headers[csp] = headers[csp].replace('upgrade-insecure-requests', '')
  }
  return headers
}

export async function localPreview(context, base) {
  if (!loopback.test(base) || context.browser().browserType().name() !== 'webkit') return
  await context.route(base + '/**', async (route) => {
    if (!route.request().isNavigationRequest()) return route.continue()
    const response = await route.fetch({ maxRetries: 2 })
    await route.fulfill({ response, headers: previewHeaders(response) })
  })
}
