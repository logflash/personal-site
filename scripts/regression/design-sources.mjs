import { createProcessor } from '@mdx-js/mdx'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import ts from 'typescript'

// These page-local wrappers aren't exported components. Check the actual
// JSX opening elements, so comments or styles can't satisfy the contract.
export function checkWrappers() {
  const owners = {
    'components/SiteShell': ['layout', 'content', 'copyright-mobile'],
    'components/Sidebar': ['sidebar', 'side-footer', 'footer-controls'],
    'components/MobileTopBar': ['mobile-top', 'mobile-header', 'identity-link'],
    'routes/$locale_.projects.slideshows': [
      'slide-gallery',
      'slide-shelf',
      'slide-entry',
      'slide-cover',
    ],
    'routes/$locale_.projects.pqueue': ['heap-page'],
    'routes/$locale_.resume_.general-translation': ['gt-article'],
  }
  function tags(path) {
    const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)
    const result = new Map()
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const attr = node.attributes.properties.find(
          (a) => ts.isJsxAttribute(a) && a.name.text === 'className',
        )
        if (attr?.initializer && ts.isStringLiteral(attr.initializer)) {
          for (const token of attr.initializer.text.split(/\s+/))
            result.set(token, node.tagName.getText(file))
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
    return result
  }
  const fixture = tags('scripts/regression/design-fixture.jsx')
  for (const [owner, classes] of Object.entries(owners)) {
    const source = tags('src/' + owner + '.tsx')
    for (const token of classes)
      if (!source.has(token) || source.get(token) !== fixture.get(token))
        throw new Error('Update the design fixture for ' + owner + ' .' + token)
  }
}

// Numeric ranges and structured metadata use their own separators.
function checkProse(text, where) {
  if (/—|\S–|–\S|·/.test(text.replace(/(?<=\d)–(?=\d)/g, '')))
    throw new Error(where + ': use spaced en dashes in prose: ' + text.slice(0, 80))
}

export function checkSources(catalogs, keys) {
  // Scope the check to navigation. Slide controls and demos use arrows as content.
  for (const dir of ['src/components', 'src/routes']) {
    for (const name of readdirSync(dir).filter((name) => name.endsWith('.tsx'))) {
      const path = dir + '/' + name
      const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)
      function visit(node) {
        if (
          ts.isJsxElement(node) &&
          ['a', 'Link', 'ProjectLink'].includes(node.openingElement.tagName.getText(file))
        ) {
          if (/[↗→←]/u.test(node.getText(file)))
            throw new Error(path + ': use LinkArrow for navigation')
        }
        ts.forEachChild(node, visit)
      }
      visit(file)
    }
  }
  const { documents, fonts, morphs } = JSON.parse(readFileSync('glyphflux.config.json', 'utf8'))
  for (const { source, target } of morphs) {
    for (const { role } of [source, target]) {
      if (!fonts[role]?.length) throw new Error('Missing Glyphflux fonts for ' + role)
      for (const path of fonts[role])
        if (!statSync(path).isFile()) throw new Error('Missing font: ' + path)
    }
  }
  // sync-mdx-messages already checks matching endpoint labels and routes.
  // Also make sure the compiler can discover them in every locale.
  const processor = createProcessor({ format: 'mdx' })
  for (const file of readdirSync('src/content/mdx').filter((name) => name.endsWith('.mdx'))) {
    function visit(node) {
      const where = file + ':' + node.position.start.line
      if (node.type === 'break' || node.name === 'br')
        throw new Error(where + ': let MDX prose wrap naturally')
      if (node.type === 'text') checkProse(node.value, where)
      const props = Object.fromEntries((node.attributes ?? []).map((a) => [a.name, a.value]))
      if (typeof props.description === 'string') {
        checkProse(props.description, where)
      }
      if (props.transition) {
        const side = node.name === 'TransitionHeading' ? 'targets' : 'sources'
        const rule = documents
          .flatMap((d) => d[side] ?? [])
          .find(
            (r) =>
              r.kind === 'element' &&
              r.name === node.name &&
              Object.entries(r.attributes ?? {}).every(([name, value]) => props[name] === value),
          )
        const label = props[rule?.textAttribute]
        if (
          !rule ||
          !label ||
          !catalogs.every(
            (c) => typeof c[keys.get(label)] === 'string' && c[keys.get(label)].trim(),
          )
        )
          throw new Error(
            where + ': check Glyphflux ' + side + ' and localized text for ' + props.transition,
          )
      }
      for (const child of node.children ?? []) visit(child)
    }
    visit(processor.parse(readFileSync('src/content/mdx/' + file, 'utf8')))
  }
}

export function checkSvg(path, source) {
  // The CSS fade mask uses percentages relative to its target instead.
  if (path === 'src/styles/slide-fade.svg') return
  const tag = source.match(/<svg\b[^>]*>/)?.[0] ?? ''
  const view = tag
    .match(/\bviewBox=["']([^"']+)["']/)?.[1]
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  if (view?.length !== 4 || !view.every(Number.isFinite) || view[2] <= 0 || view[3] <= 0)
    throw new Error(path + ': missing or invalid SVG viewBox')
  const width = Number(tag.match(/\swidth=["']([\d.]+)["']/)?.[1])
  const height = Number(tag.match(/\sheight=["']([\d.]+)["']/)?.[1])
  if (
    /preserveAspectRatio=["']none["']/.test(tag) ||
    (width && height && Math.abs(width / height - view[2] / view[3]) > 0.001)
  )
    throw new Error(path + ': SVG aspect ratio mismatch')
}
