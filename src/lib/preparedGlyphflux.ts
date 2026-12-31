import type { FontMorphPreparedLoadRequest, FontMorphLoadedSdfManifest } from 'glyphflux'

export function createPreparedGlyphfluxLoader(
  byKey: Readonly<Record<string, readonly string[]>>,
  byText: Readonly<Record<string, readonly string[]>>,
  fetchManifest: typeof fetch = fetch,
  parse: (response: Response) => Promise<FontMorphLoadedSdfManifest> = (response) =>
    response.json(),
) {
  const requests = new Map<string, Promise<FontMorphLoadedSdfManifest>>()
  const load = (url: string) => {
    let pending = requests.get(url)
    if (!pending) {
      pending = fetchManifest(url).then(async (response) => {
        if (!response.ok)
          throw new Error(`Unable to load prepared Glyphflux data: ${response.status}`)
        return parse(response)
      })
      requests.set(url, pending)
      // A document switch can cancel preparation. Allow a later attempt to retry.
      void pending.catch(() => requests.delete(url))
    }
    return pending
  }

  return (text: string, request?: FontMorphPreparedLoadRequest) => {
    if (!byText[text]) return undefined
    const urls = request
      ? [...new Set([...(byKey[request.key] ?? []), ...(byKey[request.reverseKey] ?? [])])]
      : byText[text]
    if (!urls.length) return undefined
    return Promise.all(urls.map(load)).then((manifests): FontMorphLoadedSdfManifest => {
      if (manifests.length === 1) return manifests[0]
      const joined: FontMorphLoadedSdfManifest = { version: 2, outlines: {}, sdfMorphs: {} }
      for (const part of manifests) {
        Object.assign(joined.outlines, part.outlines)
        for (const [key, morph] of Object.entries(part.sdfMorphs)) {
          const previous = joined.sdfMorphs[key]
          // Never mutate cached parts, which may also serve a reverse transition.
          joined.sdfMorphs[key] = previous
            ? { ...previous, glyphs: { ...previous.glyphs, ...morph.glyphs } }
            : morph
        }
      }
      return joined
    })
  }
}
