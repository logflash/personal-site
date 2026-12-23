import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import ts from 'typescript'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  readFileSync,
} from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import config from '../mojilint.config.ts'
import { check } from '../repos/mojilint/src/index.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
test('diff snapshots preserve source identities and original locations', () => {
  const { messages, contexts } = JSON.parse(
    execFileSync(process.execPath, ['scripts/sync-mdx-messages.js', '--snapshot'], { cwd: root }),
  )
  assert.deepEqual(messages, JSON.parse(readFileSync(join(root, 'src/_gt/en.json'), 'utf8')))
  assert.deepEqual(Object.keys(contexts).sort(), Object.keys(messages).sort())
  for (const locations of Object.values(contexts)) {
    assert.ok(
      locations.length &&
        locations.every((entry) => entry.line > 0 && entry.file.startsWith('src/')),
    )
  }
  const home = Object.keys(messages).find((key) => messages[key] === 'Home')
  assert.ok(contexts[home].some((c) => c.file.endsWith('labels.ts')))
  assert.ok(contexts[home].some((c) => c.attribute === 'returnLabel'))
})
function translationFixture(t) {
  const dir = mkdtempSync(join(root, '.text-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const file of [
    'package.json',
    'mojilint.config.ts',
    'gt.config.json',
    'scripts/sync-mdx-messages.js',
    'scripts/translation-context.js',
    'resume/content.js',
    'resume/i18n.js',
    'src/content',
    'src/data/site.ts',
    'src/lib/messageKey.ts',
    'src/lib/i18n.tsx',
    'src/lib/translationHash.ts',
    'src/lib/localePath.ts',
    'src/loadTranslations.ts',
    'src/_gt',
  ])
    cpSync(join(root, file), join(dir, file), { recursive: true })
  mkdirSync(join(dir, 'repos'))
  symlinkSync(join(root, 'repos/mojilint'), join(dir, 'repos/mojilint'), 'junction')
  const node = (args, input) =>
    execFileSync(process.execPath, args, { cwd: dir, input, encoding: 'utf8' })
  const sync = (...args) => node(['scripts/sync-mdx-messages.js', ...args])
  const diff = (...args) =>
    node(
      [
        '--import',
        'tsx',
        'repos/mojilint/src/cli.ts',
        'diff',
        'mojilint.config.ts',
        '--snapshot',
        '-',
        '--base',
        'src/_gt/en.json',
        ...args,
      ],
      sync('--snapshot'),
    )
  const labels = join(dir, 'src/content/ui/labels.ts')
  const read = (file) => readFileSync(join(dir, file), 'utf8')
  const catalogs = () => ['en', 'es', 'ja'].map((l) => read('src/_gt/' + l + '.json'))
  return { dir, labels, read, sync, diff, catalogs }
}

async function translationPreview(dir) {
  const { createServer } = await import('vite')
  const { createElement: h } = await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const server = await createServer({
    root: dir,
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  try {
    const { TranslationProvider, useTranslate } = await server.ssrLoadModule('/src/lib/i18n.tsx')
    const { translationHash } = await server.ssrLoadModule('/src/lib/translationHash.ts')
    const { loadPageTranslations } = await server.ssrLoadModule('/src/loadTranslations.ts')
    const { default: ui } = await server.ssrLoadModule('/src/content/ui/labels.ts')
    return {
      ui,
      translationHash,
      async render(locale, content) {
        const translations = await loadPageTranslations(locale)
        function Preview() {
          return content(useTranslate())
        }
        return renderToStaticMarkup(h(TranslationProvider, { locale, translations }, h(Preview)))
      },
      close: () => server.close(),
    }
  } catch (error) {
    await server.close()
    throw error
  }
}

test('Vite previews unapplied messages with their eventual GT identities', async (t) => {
  const { dir, labels, sync, catalogs } = translationFixture(t)
  sync()
  const before = catalogs()
  writeFileSync(
    labels,
    readFileSync(labels, 'utf8').replace(
      "start: 'Start recording'",
      "start: 'Preview recording', action: { text: 'Record', context: 'verb' }",
    ),
  )
  const { ui, translationHash, render, close } = await translationPreview(dir)
  t.after(close)
  const { start, action } = ui.recording
  const { messages } = JSON.parse(sync('--snapshot'))
  for (const label of [start, action]) {
    const key = translationHash(label)
    assert.equal(messages[key], typeof label === 'string' ? label : label.text)
    assert.ok(!Object.hasOwn(JSON.parse(before[0]), key))
  }
  const home = JSON.parse(before[1])[translationHash(ui.navigation.home)]
  assert.equal(
    await render('es', (gt) => [gt(ui.navigation.home), gt(start), gt(action)].join('/')),
    home + '/Preview recording/Record',
  )
  assert.deepEqual(catalogs(), before)
})

test('different meanings of one label survive extraction, patching and rendering', async (t) => {
  const { dir, labels, read, sync, diff } = translationFixture(t)
  const { msg } = await import('gt-i18n')
  const original = readFileSync(labels, 'utf8')
  writeFileSync(
    labels,
    original.replace('recording: {', "recording: { action: 'Record', entry: 'Record',"),
  )
  const shared = JSON.parse(diff('--ambiguities', '--json')).find((c) => c.source === 'Record')
  assert.deepEqual(shared.roles.sort(), ['recording.action', 'recording.entry'])
  writeFileSync(
    labels,
    original.replace(
      'recording: {',
      "recording: { action: {text:'Record',context:'verb'}, entry:{text:'Record',context:'noun'},",
    ),
  )
  writeFileSync(
    join(dir, 'src/content/mdx/Example.mdx'),
    '<ContextText text="Record" context="noun" />',
  )
  const verb = msg({ context: 'verb' })`Record`.$_hash
  const noun = msg({ context: 'noun' })`Record`.$_hash
  const snapshot = JSON.parse(sync('--snapshot'))
  assert.ok(snapshot.contexts[noun].some((c) => c.file.endsWith('Example.mdx')))
  diff('--patch', 'edit.json')
  const patch = JSON.parse(read('edit.json'))
  assert.deepEqual(Object.keys(patch.translations).sort(), [verb, noun].sort())
  patch.translations[verb] = { es: 'Grabar', ja: '記録する' }
  patch.translations[noun] = { es: 'Registro', ja: '記録' }
  writeFileSync(join(dir, 'edit.json'), JSON.stringify(patch))
  sync('--apply', 'edit.json')
  sync('--check')
  const { ui, render, close } = await translationPreview(dir)
  t.after(close)
  for (const [locale, expected] of Object.entries({
    en: 'Record/Record',
    es: 'Grabar/Registro',
    ja: '記録する/記録',
  })) {
    assert.equal(
      await render(locale, (gt) => [gt(ui.recording.action), gt(ui.recording.entry)].join('/')),
      expected,
    )
  }
})

test('a translation patch updates a copy of the site and leaves unrelated messages intact', (t) => {
  const { dir, labels, read, sync, diff, catalogs } = translationFixture(t)
  const before = catalogs()
  writeFileSync(
    labels,
    readFileSync(labels, 'utf8').replace(
      "start: 'Start recording'",
      "start: 'Start recording this page'",
    ),
  )
  const review = diff('--patch', 'edit.json')
  assert.match(review, /^modified /m)
  assert.match(review, /term "recording"/)
  assert.doesNotMatch(review, /^removed /m)
  const patch = JSON.parse(read('edit.json'))
  const keys = Object.keys(patch.translations)
  assert.equal(keys.length, 1)
  assert.equal(patch.remove.length, 1)
  const [key] = keys
  assert.deepEqual(patch.translations[key], { es: '', ja: '' })
  patch.translations[key] = {
    es: 'Iniciar la grabación de esta página',
    ja: 'このページの操作の記録を開始',
  }
  writeFileSync(join(dir, 'edit.json'), JSON.stringify(patch))
  sync('--apply', 'edit.json', '--dry-run')
  assert.deepEqual(catalogs(), before)
  sync('--apply', 'edit.json')
  sync('--check')
  assert.deepEqual(JSON.parse(diff('--json')), [])
  const after = catalogs()
  for (const [index, value] of [
    'Start recording this page',
    patch.translations[key].es,
    patch.translations[key].ja,
  ].entries()) {
    const expected = JSON.parse(before[index])
    delete expected[patch.remove[0]]
    expected[key] = value
    assert.deepEqual(JSON.parse(after[index]), expected)
  }
})

test('site text can only reach rendering through approved sources', (t) => {
  const dir = mkdtempSync(join(root, '.text-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'component.tsx')
  const valid = [
    "import ui from '../src/content/ui/labels'",
    "import { invariant } from '../src/content/ui/invariants'",
    "import { useTranslate } from '../src/lib/i18n'",
    "import { createElement,createElement as h } from 'react'",
    'const approved=[ui.navigation.home,ui.navigation.resume] as const',
    'const t=useTranslate()',
    'const rendered=t(ui.navigation.home)',
    "const raw=['Hello','world'].join(' ')",
    "const section=document.createElement('section')",
    'const Good=()=> <p title={rendered}>{invariant.name} — {rendered} {12}</p>',
    'section.textContent=rendered',
    "section.setAttribute('title',invariant.name)",
    "import React from 'react'",
    "import type { DisplayText, InvariantText } from '../src/lib/displayText'",
    'const GoodInline=()=> <span>{rendered} · {invariant.name}</span>',
    'const okProps=<input {...{value:rendered}}/>',
    'const safeSelect=<option value={raw}>{rendered}</option>',
    'const validSpread=<p {...{title:rendered}} />',
    'const validTemplate=<span>{[invariant.name,rendered]}</span>',
    'const validNumber=<p>{2 + 3}</p>',
    'const slot = <GoodInline/>',
    "const el=React.createElement('b',null,rendered)",
    "const nativeInput=document.createElement('input')",
    'const elProps={title: rendered}',
    'const create=React.createElement',
    "const attrKey='aria-label'",
    "const validBracket=section['setAttribute']('title',rendered)",
    "section.append(document.createElement('div'))",
    "const rawFromApi=JSON.parse('null')",
    'const Thunk=()=> <div>{!!raw && rendered}</div>',
  ]
  const invalid = [
    'const asElement=raw as unknown as React.ReactElement; const forgedElement=<p>{asElement}</p>',
    "const asDots=raw as '...'; const forgedDots=<p>{asDots}</p>",
    "const badEntity=<p title='&#65;'/>",
    'const labelMap: Record<string, InvariantText>=rawFromApi',
    'const assignedLabel=rawFromApi as unknown as Record<string,InvariantText>',
    'const copy=<Good aria-label={rawFromApi}/>',
    'const style={content:raw}; const fromStyle=<span style={style}/>',
    'section.style.content=raw',
    "section.style.setProperty('content',raw)",
    "const customMeta=<meta name='twitter:description' {...{content:raw}}/>",
    "const rawButton=React.createElement('button',{children:raw})",
    "const html=React.createElement('span',{dangerouslySetInnerHTML:{__html:raw}})",
    'const flow=React.forwardRef(()=>raw)',
    "const call=section.setAttribute.call(section,'title',raw)",
    'const cmpProps=<Good aria-description={raw}/>',
    'const nestedChild=<div>{[raw].map(word=>word)}</div>',
    'const rawCss=<style>{raw}</style>',
    'const shortcut=()=>raw; const Dynamic=React.memo(shortcut)',
    'const invalidNode = <b>{raw && raw}</b>',
    "section.setAttribute('aria-valuetext',raw)",
    'section.outerText=raw',
    'document.title=raw',
    'const textNode=new Text(rendered);textNode.data=raw',
    'const rawHint = <button aria-description={raw}/> ',
    'const rawAttribute=<img ALT={raw} />',
    'const notAllowed=<div dangerouslySetInnerHTML={rawFromApi}/>',
    'const rawRecord=<Good labels={{rec:raw}}/>',
    'const heading=()=>raw; const Comp=heading; const skipped=React.createElement(Comp)',
    "const badAttr=React.createElement('input',{placeholder:raw})",
    'const injectedScript=<script>{raw}</script>',

    'const spreadInput=<input {...{value:raw}}/>',
    'const spreadLabels=<Good {...{labels:{stop:raw}}}/>',
    'const spreadText=<Good {...{text:raw}}/>',
    'const embedded=<iframe srcDoc={raw}/>',
    'const bareReturn=React.memo(()=>raw)',
    "const fromAlias=create('span',null,raw)",
    "const propAlias=create('span',{'aria-label':raw})",
    "const createdInput=React.createElement('input',{value:raw})",
    'const escaped=<p>{raw as unknown as React.ReactElement}</p>',
    'const coerced=<p>{raw as never}</p>',
    'const nested=(raw as unknown as {v:InvariantText}).v',
    'const forged=[raw] as InvariantText[]',
    'const untrusted:DisplayText=rawFromApi',
    'const valueFromApi=<Good labels={{stop:rawFromApi}}/>',
    "const spoof=<b>{raw as '...'}</b>",
    'const escapedWord=<span>&#72;&#105;</span>',
    "const htmlTag=<meta property='og:title' content={raw}/>",
    'const hiddenStyle=<style>{raw}</style>',
    'const assigned=Object.assign(section,{textContent:raw})',
    "section['setAttribute']('title',raw)",
    "section.setAttribute('TITLE', raw)",
    "nativeInput.setAttribute('value',raw)",
    'section.setAttribute(attrKey,raw)',
    'section.textContent ??= raw',
    'section.innerText ||= raw',
    "section.insertAdjacentText('beforeend',raw)",
    'section.append(new Text(raw))',
    "const setter=section.setAttribute.bind(section);setter('aria-label',raw)",
    "const dynamicName='title';section[dynamicName]=raw",
    'const anonymous=()=>raw; const BadAlias=anonymous; const badRender=<BadAlias/>',
    'const BadMap={Label:()=>raw}; const badMap=<BadMap.Label/>',
    'const Empty=()=> <><template>{raw}</template></>',
    'const injected=<div style={{content:raw}}/>',
    'const wrong=<p>{(raw as any) as DisplayText}</p>',
    'const localizedLabel=<div>{ui.navigation.home + raw}</div>',
    "const alias=h('span',null,raw)",
    "const cast=raw as import('../src/lib/displayText').DisplayText",
    "const meta=<meta name='description' content={raw}/>",
    'const templated=<span>{\`Hi \${rendered}\`}</span>',
    'const greeting=<span>{raw}</span>',
    'const direct=<div>Untranslated</div>',
    'const source=<p>{ui.navigation.home}</p>',
    'const BadReturn=()=>raw',
    'const Helper=()=> <div>{String(raw)}</div>',
    'const props=<a {...{title:raw}}/>',
    'const label=<input aria-label={raw}/>',
    'const child=<Good>{raw}</Good>',
    'const items=<div>{[raw]}</div>',
    'const alt=<img alt={rendered || raw}/>',
    'section.innerText=raw',
    "section['textContent']=raw",
    "section.setAttribute('title',raw)",
    'section.append(raw)',
    "const metadata={name:'description',content:raw}",
    'const unsafe=<div dangerouslySetInnerHTML={{__html:raw}}/>',
    "const node=createElement('span',null,raw)",
    'const escape=<p>{raw as any}</p>',
    "const fake=raw as import('../src/lib/displayText').InvariantText",
    'const out=t(raw)',
    'const extra=<Good labels={{stop:raw}}/>',
    'const replay=<Good frameTitle={raw}/>',
    'const structuredData={jobTitle:raw}',
  ]
  // Each case occupies its own line. An unrelated diagnostic cannot
  // make a missed example pass, and parser recovery cannot hide mistakes.
  const fixture = [...valid, ...invalid].join('\n')
  const parsed = ts.createSourceFile(file, fixture, ts.ScriptTarget.Latest)
  assert.deepEqual(
    parsed.parseDiagnostics.map((d) => d.messageText),
    [],
  )
  writeFileSync(file, fixture)
  const findings = check({ ...config, extraFiles: [...config.extraFiles, file] }, root)
  const path = relative(root, file).replaceAll('\\', '/')
  const unexpected = findings.filter((i) => i.file !== path || i.line <= valid.length)
  assert.deepEqual(unexpected, [])
  const lines = new Set(findings.map((i) => i.line))
  const missed = invalid.filter((_, i) => !lines.has(valid.length + i + 1))
  assert.deepEqual(missed, [])
})
