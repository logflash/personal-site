import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkDisplayText } from './display-text.js'
import { isMessageTree } from '@generaltranslation/icu'
import { forEachPlaceholder } from '@generaltranslation/icu/internal'

const root = fileURLToPath(new URL('../', import.meta.url))
const json = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const errors = []

function variables(message) {
  if (typeof message === 'string') return []
  if (isMessageTree(message)) {
    const fields = new Set()
    forEachPlaceholder(message, ([name, kind]) => fields.add(JSON.stringify([name, kind])))
    return [...fields].sort()
  }
  if (Array.isArray(message)) return message.flatMap(variables).sort()
  if (message?.v === 'v') return [message.k]
  if (message?.t === 'span' && message.c) return variables(message.c)
  throw new Error('Invalid structured GT message')
}

const en = json('src/_gt/en.json')
for (const locale of json('gt.config.json').locales) {
  const catalog = json('src/_gt/' + locale + '.json')
  for (const key of new Set([...Object.keys(en), ...Object.keys(catalog)])) {
    const source = en[key],
      value = catalog[key]
    if (!source) errors.push(locale + ' unused ' + key + ' ' + JSON.stringify(value))
    else if (
      !value ||
      typeof source !== typeof value ||
      (typeof value === 'string' && !value.trim())
    )
      errors.push(locale + ' missing ' + key + ' ' + JSON.stringify(source))
    else if (JSON.stringify(variables(source)) !== JSON.stringify(variables(value)))
      errors.push(locale + ' variable mismatch ' + key)
  }
}

errors.push(...checkDisplayText(root))
if (errors.length) throw new Error(errors.join('\n'))
console.log(
  'Checked ' + Object.keys(en).length + ' content messages, translation catalogs and UI source.',
)
