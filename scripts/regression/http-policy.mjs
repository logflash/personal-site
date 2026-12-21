import assert from 'node:assert/strict'
import { baseUrl } from './browser.mjs'

const expectedHeaders = {
  'cache-control': /(?:^|,\s*)private(?:\s*,|$).*no-store|(?:^|,\s*)no-store(?:\s*,|$).*private/i,
  'cross-origin-embedder-policy': /^require-corp$/i,
  'cross-origin-opener-policy': /^same-origin$/i,
  'cross-origin-resource-policy': /^same-origin$/i,
  'origin-agent-cluster': /^\?1$/,
  'referrer-policy': /^strict-origin-when-cross-origin$/i,
  'x-content-type-options': /^nosniff$/i,
  'x-frame-options': /^DENY$/i,
  'x-permitted-cross-domain-policies': /^none$/i,
}

export async function assertHttpPolicy() {
  const preprint = await fetch(`${baseUrl}/preprints/cgm_clf.pdf`, { method: 'HEAD' })
  assert.equal(preprint.status, 200)
  assert.equal(preprint.headers.get('content-type'), 'application/pdf')
  assert.equal(preprint.headers.get('x-robots-tag'), 'noindex, nofollow')

  const first = await fetch(`${baseUrl}/en`)
  assert.equal(first.status, 200)
  const html = await first.text()

  for (const [name, expected] of Object.entries(expectedHeaders)) {
    assert.match(first.headers.get(name) ?? '', expected, `${name} must be hardened`)
  }

  const permissionsPolicy = first.headers.get('permissions-policy') ?? ''
  assert.ok(
    permissionsPolicy.includes('clipboard-write=(self)'),
    'Copy buttons need same-origin clipboard writes',
  )
  for (const feature of ['camera=()', 'clipboard-read=()', 'microphone=()', 'usb=()']) {
    assert.ok(permissionsPolicy.includes(feature), `Permissions-Policy must disable ${feature}`)
  }

  const csp = first.headers.get('content-security-policy') ?? ''
  for (const directive of [
    "default-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "script-src-attr 'none'",
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    "require-trusted-types-for 'script'",
    'trusted-types default glyphflux-worker',
  ]) {
    assert.ok(csp.includes(directive), `CSP must contain ${directive}`)
  }

  const nonce = csp.match(/'nonce-([^']+)'/)?.[1]
  assert.ok(nonce, 'CSP must contain a per-response nonce')
  assert.ok(
    csp.includes(
      `style-src-elem 'self' 'nonce-${nonce}' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='`,
    ),
    'stylesheet elements must be same-origin, nonced, or the rrweb empty element',
  )
  assert.ok(
    !csp.includes("style-src 'self' 'unsafe-inline'"),
    'unsafe-inline must not apply to stylesheet elements',
  )
  assert.match(
    html,
    new RegExp(`<meta[^>]+property="csp-nonce"[^>]+content="${nonce}"`),
    'the nonce meta tag must match the response policy',
  )
  for (const match of html.matchAll(/<script\b([^>]*)>/gi)) {
    assert.match(match[1], new RegExp(`\\bnonce="${nonce}"`), 'every script must carry the nonce')
  }

  const second = await fetch(`${baseUrl}/en`)
  const secondCsp = second.headers.get('content-security-policy') ?? ''
  const secondNonce = secondCsp.match(/'nonce-([^']+)'/)?.[1]
  assert.ok(secondNonce)
  assert.notEqual(secondNonce, nonce, 'CSP nonces must not be reused')
  await second.body?.cancel()

  const crossSite = await fetch(`${baseUrl}/en`, {
    method: 'POST',
    headers: { origin: 'https://attacker.invalid' },
  })
  assert.equal(crossSite.status, 403, 'cross-site mutations must be rejected')

  const oversized = await fetch(`${baseUrl}/en`, {
    method: 'POST',
    headers: { origin: baseUrl, 'content-type': 'application/octet-stream' },
    body: new Uint8Array(1024 * 1024 + 1),
  })
  assert.equal(oversized.status, 413, 'oversized request bodies must be rejected')

  const encoded = await fetch(`${baseUrl}/en`, {
    method: 'POST',
    headers: {
      origin: baseUrl,
      'content-encoding': 'gzip',
      'content-type': 'application/octet-stream',
    },
    body: new Uint8Array([0]),
  })
  assert.equal(encoded.status, 415, 'encoded request bodies must be rejected')

  const unsupported = await fetch(`${baseUrl}/en`, { method: 'PROPFIND' })
  assert.equal(unsupported.status, 405, 'unsupported HTTP methods must be rejected')
  assert.match(unsupported.headers.get('allow') ?? '', /GET/)
}
