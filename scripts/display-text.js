import ts from 'typescript'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const visible = new Set([
  'children',
  'title',
  'alt',
  'placeholder',
  'aria-label',
  'aria-description',
  'aria-valuetext',
  'aria-roledescription',
  'aria-placeholder',
  'frameTitle',
  'srcDoc',
  'text',
  'label',
  'defaultValue',
  'innerText',
  'textContent',
  'nodeValue',
  'ariaLabel',
  'ariaDescription',
  'ariaValueText',
  'innerHTML',
  'outerHTML',
  'outerText',
  'dangerouslySetInnerHTML',
  '__html',
])
const formFields = new Set(['input', 'button', 'textarea'])
const textAttributes = new Set([...visible, 'value'].map((name) => name.toLowerCase()))
function textProp(name, tag) {
  if (name === 'value') return formFields.has(tag)
  if (name === 'content') return tag === 'meta' || tag === 'style'
  return visible.has(name) || textAttributes.has(name.toLowerCase())
}
const setters = new Set(['setAttribute', 'setAttributeNS'])
const methods = new Set([
  'append',
  'prepend',
  'before',
  'after',
  'replaceWith',
  'replaceChildren',
  'createTextNode',
  'insertAdjacentText',
  'insertAdjacentHTML',
  'write',
  'writeln',
  'fillText',
  'strokeText',
  'alert',
  'prompt',
  'confirm',
])
const metadata = new Set([
  'description',
  'og:description',
  'og:title',
  'twitter:description',
  'twitter:title',
])
const flags = ts.TypeFlags

export function checkDisplayText(root, extra = []) {
  const config = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile)
  const { fileNames, options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root, {
    allowJs: true,
  })
  const resume = readdirSync(join(root, 'resume'))
    .filter((file) => file.endsWith('.js') && !file.endsWith('.test.js'))
    .map((file) => join(root, 'resume', file))
  const files = [...fileNames, ...resume, ...extra]
  const program = ts.createProgram(files, options)
  const checker = program.getTypeChecker()
  const types = program.getSourceFile(join(root, 'src/lib/displayText.ts'))
  const named = (name) =>
    checker.getTypeAtLocation(types.statements.find((s) => s.name?.text === name))
  const display = named('DisplayText')
  const source = named('SourceText')
  const localized = named('LocalizedText')
  const invariant = named('InvariantText')
  // Trusted conversion points for MDX, catalog results, and external data.
  // All other components must preserve these types instead of casting to them.
  const displayOrigins = new Map([
    [source, ['components/MdxContent.tsx', 'content/ui/labels.ts']],
    [localized, ['lib/i18n.tsx', 'lib/seo.ts', 'lib/contributionLabels.ts']],
    [
      invariant,
      [
        'content/ui/invariants.ts',
        'lib/sanitizeDisplayPath.ts',
        'components/MdxContent.tsx',
        'components/PublicationAuthors.tsx',
        'components/PublicationTools.tsx',
        'components/ContributionGraph.tsx',
        'components/MobileTopBar.tsx',
      ],
    ],
  ])
  function sourcePath(node) {
    return relative(join(root, 'src'), node.getSourceFile().fileName).replaceAll('\\', '/')
  }
  function checkProperties(node, tag = '', type = checker.getTypeAtLocation(node)) {
    for (const part of type.isUnion() ? type.types : [type]) {
      if (
        part.flags & (flags.Any | flags.Unknown | flags.TypeParameter) ||
        checker.getIndexTypeOfType(part, ts.IndexKind.String)
      )
        report(node, 'unchecked text props')
      for (const prop of checker.getPropertiesOfType(part)) {
        const value = checker.getTypeOfSymbolAtLocation(prop, node)
        if (prop.name === 'labels' && tag !== 'labels') checkProperties(node, 'labels', value)
        if ((tag === 'labels' || textProp(prop.name, tag)) && !safe(value))
          report(node, 'unchecked ' + prop.name)
      }
    }
  }
  function checkRenderResult(node) {
    for (const sig of checker.getTypeAtLocation(node).getCallSignatures()) {
      const type = sig.getReturnType()
      if (
        (type.isUnion() ? type.types : [type]).some(
          (t) => t.flags & flags.StringLike && !safe(t),
        ) &&
        sig.declaration &&
        !sig.declaration.getSourceFile().isDeclarationFile
      )
        report(node, 'component returns unclassified text')
    }
  }
  function checkComponent(node) {
    const body = node.body
    if (!body) return
    if (!ts.isBlock(body)) return inspect(body)
    function returns(n) {
      if (ts.isFunctionLike(n)) return
      if (ts.isReturnStatement(n)) inspect(n.expression)
      else ts.forEachChild(n, returns)
    }
    returns(body)
  }
  const errors = []
  // Generated CSS content can bypass JSX. Allow decoration and the CSS
  // keywords that suppress pseudo-elements, but keep words in React.
  for (const file of readdirSync(join(root, 'src'), { recursive: true })) {
    if (!file.endsWith('.css') || file.startsWith('generated')) continue
    const css = readFileSync(join(root, 'src', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [, value] of css.matchAll(/(?:^|[;{])\s*content\s*:\s*([^;}]+)/gi)) {
      if (
        !/^(none|normal|inherit|initial|unset|revert)$/i.test(value.trim()) &&
        /\p{L}|\\/u.test(value)
      )
        errors.push(file + ' move CSS text into a localized component')
    }
  }
  function report(node, why = 'unclassified display text') {
    const file = node.getSourceFile()
    const { line } = file.getLineAndCharacterOfPosition(node.getStart())
    errors.push(
      relative(root, file.fileName) +
        ':' +
        (line + 1) +
        ' ' +
        why +
        ' ' +
        node.getText().trim().slice(0, 88),
    )
  }
  function safe(type) {
    if (type.isUnion()) return type.types.every(safe)
    if (type.flags & (flags.Any | flags.Unknown | flags.TypeParameter | flags.Never)) return false
    if (
      type.flags &
      (flags.Null |
        flags.Undefined |
        flags.BooleanLike |
        flags.NumberLike |
        flags.BigIntLike |
        flags.Void)
    )
      return true
    if (type.isStringLiteral() && !/\p{L}/u.test(type.value)) return true
    if (checker.isTypeAssignableTo(type, display)) return true
    if (checker.isArrayType(type) || checker.isTupleType(type))
      return checker.getTypeArguments(type).every(safe)
    return !!(type.getProperty('props') && type.getProperty('type') && type.getProperty('key'))
  }
  function inspect(node) {
    if (!node) return
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
      const target = checker.getTypeAtLocation(node)
      // Only the router supplies the root element, typed by TanStack as ReactNode.
      if (
        sourcePath(node) === 'routes/__root.tsx' &&
        node.expression.getText() === 'children' &&
        node.type.getText() === 'ReactElement'
      )
        return
      if (
        !(target.flags & (flags.Any | flags.Never)) &&
        checker.isTypeAssignableTo(target, display)
      )
        return
      if (!safe(target)) return report(node)
      return inspect(node.expression)
    }
    if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node))
      return inspect(node.expression)
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) return
    if (ts.isStringLiteralLike(node) && ts.isJsxAttribute(node.parent) && /&#\d+;/.test(node.text))
      return report(node)
    if (ts.isStringLiteralLike(node) && !/\p{L}/u.test(node.text)) return
    if (ts.isJsxText(node)) {
      if (/(?:\p{L}|&#\d+;)/u.test(node.text.replaceAll('&nbsp;', ''))) report(node)
      return
    }
    if (ts.isConditionalExpression(node)) {
      inspect(node.whenTrue)
      inspect(node.whenFalse)
      return
    }
    if (ts.isBinaryExpression(node)) {
      if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
        return inspect(node.right)
      if (
        [
          ts.SyntaxKind.BarBarToken,
          ts.SyntaxKind.QuestionQuestionToken,
          ts.SyntaxKind.PlusToken,
        ].includes(node.operatorToken.kind)
      ) {
        inspect(node.left)
        inspect(node.right)
        return
      }
    }
    if (ts.isTemplateExpression(node)) {
      if (
        [node.head, ...node.templateSpans.map((p) => p.literal)].some((p) => /\p{L}/u.test(p.text))
      )
        report(node)
      for (const p of node.templateSpans) inspect(p.expression)
      return
    }
    if (!safe(checker.getTypeAtLocation(node))) report(node)
  }
  // Follow imported and local aliases, including a bound DOM method.
  function callName(fn, seen = new Set()) {
    if (ts.isPropertyAccessExpression(fn)) return fn.name.text
    if (ts.isElementAccessExpression(fn)) return fn.argumentExpression.text
    if (
      ts.isCallExpression(fn) &&
      ts.isPropertyAccessExpression(fn.expression) &&
      fn.expression.name.text === 'bind'
    )
      return callName(fn.expression.expression, seen)
    if (!ts.isIdentifier(fn)) return undefined
    const symbol = checker.getSymbolAtLocation(fn)
    if (!symbol || seen.has(symbol)) return fn.text
    seen.add(symbol)
    if (symbol.flags & ts.SymbolFlags.Alias) return checker.getAliasedSymbol(symbol).name
    const decl = symbol.valueDeclaration
    if (decl && ts.isVariableDeclaration(decl) && decl.initializer)
      return callName(decl.initializer, seen) ?? fn.text
    return fn.text
  }
  function checkAssertion(node, untyped = false) {
    if (node.type.getText() === 'const') return // Const assertions preserve provenance.
    const target = checker.getTypeAtLocation(node)
    if (target.flags & (flags.Never | flags.Any)) {
      if (!untyped) report(node, 'unsafe assertion')
      return
    }
    if (!untyped) {
      const input = checker.getTypeAtLocation(node.expression)
      if (target.isStringLiteral() && safe(target) && !safe(input))
        report(node, 'unchecked literal assertion')
      if (
        target.getProperty('props') &&
        target.getProperty('key') &&
        !input.getProperty('props') &&
        sourcePath(node) !== 'routes/__root.tsx'
      )
        report(node, 'unchecked element assertion')
    }
    const seen = new Set()
    function checkType(type, depth = 0) {
      if (seen.has(type) || type.flags & (flags.Any | flags.Unknown | flags.Never)) return
      if (depth > 12) return report(node, 'cannot verify deeply nested text assertion')
      seen.add(type)
      if (type.isUnion()) return type.types.forEach((part) => checkType(part, depth + 1))
      for (const [brand, allowed] of displayOrigins) {
        if (checker.isTypeAssignableTo(type, brand)) {
          if (
            untyped ||
            !allowed.includes(sourcePath(node)) ||
            ts.isStringLiteralLike(node.expression)
          )
            report(node, 'unauthorized text assertion')
          return
        }
      }
      if (checker.isArrayType(type) || checker.isTupleType(type))
        checker.getTypeArguments(type).forEach((t) => checkType(t, depth + 1))
      else if (
        type.flags & flags.Object &&
        type.objectFlags & (ts.ObjectFlags.Anonymous | ts.ObjectFlags.Mapped)
      ) {
        for (const prop of type.getProperties())
          checkType(checker.getTypeOfSymbolAtLocation(prop, node), depth + 1)
        for (const info of checker.getIndexInfosOfType(type)) checkType(info.type, depth + 1)
      }
    }
    checkType(target)
  }
  function visit(node) {
    if (
      ts.isImportDeclaration(node) &&
      !sourcePath(node).startsWith('content/') &&
      /^gt-(react|tanstack-start|i18n)(\/|$)/.test(node.moduleSpecifier.text) &&
      node.moduleSpecifier.text !== 'gt-i18n/internal'
    )
      report(node, 'declare translations under src/content/')
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) checkAssertion(node)
    if (ts.isVariableDeclaration(node) && node.initializer && node.type) {
      if (checker.getTypeAtLocation(node.initializer).flags & flags.Any) checkAssertion(node, true)
    }
    if (ts.isNewExpression(node) && node.expression.getText() === 'Text')
      inspect(node.arguments?.[0])
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      // A component may be referenced by an alias or an object property.
      checkRenderResult(node.tagName)
    }
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node) ||
      ts.isMethodDeclaration(node)
    ) {
      const name =
        node.name?.getText() ??
        (ts.isVariableDeclaration(node.parent) ? node.parent.name.getText() : '')
      if (
        /^[A-Z]/.test(name) ||
        ts.isExportAssignment(node.parent) ||
        name === 'render' ||
        (ts.isCallExpression(node.parent) &&
          ['memo', 'forwardRef'].includes(callName(node.parent.expression)))
      )
        checkComponent(node)
    }
    if (ts.isJsxText(node)) inspect(node)
    if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) {
      const tag = ts.isJsxElement(node.parent) && node.parent.openingElement.tagName.getText()
      if (tag !== 'script' || sourcePath(node) !== 'routes/__root.tsx') inspect(node)
    }
    if (ts.isJsxAttribute(node)) {
      const tag = node.parent.parent.tagName.getText()
      const name = node.name.getText()
      if (
        tag === 'meta' &&
        name === 'content' &&
        node.parent.properties.some((p) => metadata.has(p.initializer?.text))
      )
        inspect(node.initializer)
      if (name === 'style' && node.initializer?.expression)
        checkProperties(node.initializer.expression, 'style')
      if (name === 'labels' && node.initializer?.expression)
        checkProperties(node.initializer.expression, 'labels')
      if (name === 'text' && node.initializer) {
        const value = node.initializer.expression ?? node.initializer
        if (tag === 'Copy') {
          if (!checker.isTypeAssignableTo(checker.getTypeAtLocation(value), source))
            report(value, 'expected a source message')
        } else inspect(value)
      }
      if (name !== 'text' && name !== 'content' && textProp(name, tag)) inspect(node.initializer)
    }
    if (ts.isJsxSpreadAttribute(node))
      checkProperties(node.expression, node.parent.parent.tagName.getText())
    if (ts.isBinaryExpression(node) && ts.isAssignmentOperator(node.operatorToken.kind)) {
      const lhs = node.left
      const key = ts.isPropertyAccessExpression(lhs)
        ? lhs.name.text
        : ts.isElementAccessExpression(lhs)
          ? ts.isStringLiteralLike(lhs.argumentExpression)
            ? lhs.argumentExpression.text
            : undefined
          : null
      if (
        visible.has(key) ||
        key === 'value' ||
        (key === 'data' && checker.getTypeAtLocation(lhs.expression).getProperty('nodeType')) ||
        (key === 'content' && checker.getTypeAtLocation(lhs.expression).getProperty('cssText'))
      )
        inspect(node.right)
      if (
        ts.isElementAccessExpression(lhs) &&
        key === undefined &&
        checker.getTypeAtLocation(lhs.expression).getProperty('nodeType')
      )
        report(node, 'unchecked DOM property')
    }
    if (ts.isCallExpression(node)) {
      const fn = node.expression
      const explicitReceiver = ts.isPropertyAccessExpression(fn) && fn.name.text === 'call'
      const name = callName(explicitReceiver ? fn.expression : fn)
      const args = explicitReceiver ? node.arguments.slice(1) : node.arguments
      if (name === 'setProperty' && args[0]?.text === 'content') inspect(args[1])
      if (args[0] && ['memo', 'forwardRef', 'createElement'].includes(name))
        checkRenderResult(args[0])
      if (
        name === 'assign' &&
        args[0] &&
        checker.getTypeAtLocation(args[0]).getProperty('nodeType')
      ) {
        for (const props of args.slice(1)) checkProperties(props, 'input')
      }
      const signature = checker.getResolvedSignature(node)
      const param = signature?.parameters[0]
      if (param && args[0] && checker.getTypeOfSymbolAtLocation(param, node) === source) {
        const argType = checker.getTypeAtLocation(args[0])
        if (argType.flags & flags.Any || !checker.isTypeAssignableTo(argType, source))
          report(args[0], 'use a message from src/content/')
      }
      if (
        (name === 'createElement' &&
          (!ts.isPropertyAccessExpression(fn) || fn.expression.getText() !== 'document')) ||
        name === 'cloneElement' ||
        name === 'createPortal'
      ) {
        if (name === 'createPortal') inspect(args[0])
        else {
          if (args[1]) checkProperties(args[1], args[0]?.text)
          args.slice(2).forEach(inspect)
        }
      }
      if (setters.has(name)) {
        const i = name === 'setAttribute' ? 0 : 1
        const attr = node.arguments[i]
        if (attr && (!ts.isStringLiteralLike(attr) || textAttributes.has(attr.text.toLowerCase())))
          inspect(node.arguments[i + 1])
      }
      if (methods.has(name)) {
        if (name.startsWith('insertAdjacent')) inspect(args[1])
        else if (
          ['fillText', 'strokeText', 'createTextNode', 'alert', 'confirm', 'prompt'].includes(name)
        )
          inspect(args[0])
        else
          for (const arg of args)
            if (!checker.getTypeAtLocation(arg).getProperty('nodeType')) inspect(arg)
      }
    }
    if (
      (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) &&
      !sourcePath(node).startsWith('../resume/') &&
      sourcePath(node) !== 'content/ui/labels.ts'
    ) {
      const key = node.name.text
      const value = node.initializer ?? node.name
      if (key === 'title' || key === 'jobTitle' || key === '__html') inspect(value)
      if (
        key === 'content' &&
        node.parent.properties.some(
          (p) => ['name', 'property'].includes(p.name?.text) && metadata.has(p.initializer?.text),
        )
      )
        inspect(value)
    }
    ts.forEachChild(node, visit)
  }
  for (const path of files) {
    const rel = relative(root, path).replaceAll('\\', '/')
    if (/^(src\/generated\/|src\/routeTree\.gen)|\.d\.ts$/.test(rel)) continue
    const file = program.getSourceFile(path)
    if (file) visit(file)
  }
  return errors
}
