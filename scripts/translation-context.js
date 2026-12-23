import { readFile } from 'node:fs/promises'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

// Keep neighbors within a single card, paragraph group or UI section.
function neighbors(entries, lines) {
  return entries.map(({ message, ...usage }, index) => {
    const nearby = [entries[index - 1], entries[index + 1]]
      .map((entry) => entry?.message)
      .filter((text) => text && text !== message && text !== usage.heading)
      .map((text) => (text.length > 135 ? text.slice(0, 134) + '…' : text))
    if (nearby.length) usage.nearby = nearby
    if (!usage.heading && !nearby.length && usage.line) {
      usage.snippet = lines
        .slice(Math.max(0, usage.line - 2), usage.line + 1)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180)
    }
    return { message, ...usage }
  })
}

export function mdxUsages(tree, path, source, translatedAttribute) {
  const file = path.replaceAll('\\', '/')
  const lines = source.split(/\r?\n/)
  const groups = []
  function group() {
    const entries = []
    groups.push(entries)
    return entries
  }
  function walk(node, parent, entries, heading) {
    const component = node.name ?? parent
    const attrs = (node.attributes ?? []).filter((attr) => typeof attr.value === 'string')
    const title = ['translatedName', 'title', 'name', 'translatedLabel', 'label']
      .map((key) => attrs.find((a) => a.name === key)?.value)
      .find(Boolean)
    if (node.name) entries = group()
    function add(message, where, attribute, identity) {
      if (!message?.trim()) return
      const label = title && title !== message ? title : heading
      entries.push({
        message,
        file,
        line: where.position?.start.line,
        component,
        attribute,
        role: [component, attribute ?? node.type].filter(Boolean).join('.'),
        identity,
        heading: label !== message ? label : undefined,
      })
    }
    if (node.name === 'ContextText') {
      const text = attrs.find((a) => a.name === 'text')
      add(text.value, text, 'text', attrs.find((a) => a.name === 'context').value)
    }
    for (const attr of attrs)
      if (translatedAttribute(component, attr.name)) add(attr.value, attr, attr.name)
    if (node.type === 'text' || node.type === 'inlineCode') {
      add(node.value.trim(), node)
      return
    }
    let section = title ?? heading
    for (const child of node.children ?? []) {
      if (child.type === 'heading') {
        section = child.children
          .map((c) => c.value)
          .join('')
          .trim()
        entries = group()
      }
      walk(child, component, entries, section)
    }
  }
  walk(tree, undefined, group())
  return groups.flatMap((entries) => neighbors(entries, lines))
}

async function uiSource(name) {
  const file = 'src/content/ui/' + name + '.ts'
  const source = await readFile(new URL('../' + file, import.meta.url), 'utf8')
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  const line = (node) => ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1
  return { file, ast, line, lines: source.split(/\r?\n/) }
}

async function labelUsages(ui) {
  const { file, ast, line, lines } = await uiSource('labels')
  const entries = []
  function visit(node) {
    if (ts.isPropertyAssignment(node) && ts.isObjectLiteralExpression(node.initializer)) {
      const group = []
      for (const prop of node.initializer.properties) {
        if (!ts.isPropertyAssignment(prop)) continue
        const value = prop.initializer
        const values = ts.isArrayLiteralExpression(value) ? value.elements : [value]
        for (const [index, item] of values.entries()) {
          const component = node.name.getText(ast)
          const name = prop.name.text ?? prop.name.getText(ast)
          const raw = ui[component]?.[name]
          const message = Array.isArray(raw) ? raw[index] : raw
          if (!message) continue
          const note = ts.getJSDocTags(prop).find((tag) => tag.tagName.text === 'context')?.comment
          group.push({
            message: typeof message === 'string' ? message : message.text,
            identity: message.context,
            role: component + '.' + name,
            file,
            line: line(item),
            component,
            attribute: name + (values.length > 1 ? '[' + index + ']' : ''),
            meaning: typeof note === 'string' ? note : undefined,
          })
        }
      }
      entries.push(...neighbors(group, lines))
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
  return entries
}

// Resolve direct UI references by import binding. Only parse local source files,
// without pulling dependencies or generated catalogs into the program.
function labelReferences(ui) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const files = ts.sys.readDirectory(
    root,
    ['.tsx', '.ts'],
    ['src/generated', 'src/routeTree.gen.ts'],
    ['src/**/*'],
  )
  const program = ts.createProgram(files, {
    noLib: true,
    noResolve: true,
    types: [],
    jsx: ts.JsxEmit.Preserve,
  })
  const checker = program.getTypeChecker()
  const entries = []
  for (const ast of program.getSourceFiles()) {
    const binding = ast.statements.find(
      (s) => ts.isImportDeclaration(s) && s.moduleSpecifier.text.endsWith('/content/ui/labels'),
    )?.importClause?.name
    if (!binding) continue
    const symbol = checker.getSymbolAtLocation(binding)
    if (!symbol) continue
    const file = relative(root, ast.fileName).replaceAll('\\', '/')
    const lines = ast.text.split(/\r?\n/)
    function visit(node) {
      if (
        ts.isPropertyAccessExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        checker.getSymbolAtLocation(node.expression.expression) === symbol
      ) {
        const message = ui[node.expression.name.text]?.[node.name.text]
        if (typeof message !== 'string' && !message?.context) return
        if (
          ts.isCallExpression(node.parent) &&
          node.parent.expression.getText(ast) === 'translationHash'
        )
          return
        const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1
        const attr = ts.findAncestor(node, ts.isJsxAttribute)
        const tags = []
        for (let parent = node.parent; parent; parent = parent.parent) {
          if (ts.isJsxSelfClosingElement(parent) || ts.isJsxOpeningElement(parent))
            tags.push(parent.tagName.getText(ast))
          if (ts.isJsxElement(parent)) tags.push(parent.openingElement.tagName.getText(ast))
          if (tags.length === 2 || ts.isFunctionLike(parent)) break
        }
        entries.push({
          file,
          line,
          message: typeof message === 'string' ? message : message.text,
          identity: message.context,
          component: tags.reverse().join(' > ') || undefined,
          attribute: attr?.name.getText(ast),
          snippet: lines[line - 1].trim().slice(0, 180),
        })
      }
      ts.forEachChild(node, visit)
    }
    visit(ast)
  }
  return entries
}

export async function indexContexts(usages, hashes, daily, summary, ui, messageKey) {
  const result = Object.create(null)
  for (const { message, ...usage } of [
    ...usages,
    ...(await labelUsages(ui)),
    ...labelReferences(ui),
  ]) {
    const hash = usage.identity
      ? hashes[messageKey({ text: message, context: usage.identity })]
      : (hashes[message] ?? hashes[message.replace(/\s+/g, ' ')])
    if (typeof hash === 'string') (result[hash] ??= []).push(usage)
  }
  for (const [name, hash] of [
    ['calendar', daily],
    ['contributionSummary', summary],
  ]) {
    const { file, ast, line } = await uiSource(name)
    const statement = ast.statements.find(
      (s) =>
        ts.isExportAssignment(s) ||
        s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
    )
    result[hash] = [
      {
        file,
        line: statement ? line(statement) : 1,
        component: name,
        snippet: statement?.getText(ast).slice(0, 200),
      },
    ]
  }
  return result
}
