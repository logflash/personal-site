import { localeHead, SITE_URL } from './seo'

const DESTINATION = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]!
  })

/** Serve site preview metadata; only a browser executes the onward navigation. */
export function emeraldHtml(nonce: string) {
  const metadata = localeHead('en')
    .meta.map((entry) => {
      if ('title' in entry) return `<title>${escapeHtml(entry.title!)}</title>`
      const content = entry.property === 'og:url' ? `${SITE_URL}/emerald` : entry.content!
      const attribute = entry.property
        ? `property="${escapeHtml(entry.property)}"`
        : `name="${escapeHtml(entry.name!)}"`
      return `<meta ${attribute} content="${escapeHtml(content)}">`
    })
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
${metadata}
<link rel="icon" href="/favicon.png">
</head>
<body>
<script nonce="${escapeHtml(nonce)}">window.location.replace(${JSON.stringify(DESTINATION)})</script>
<noscript><a href="${escapeHtml(DESTINATION)}">YouTube</a></noscript>
</body>
</html>`
}
