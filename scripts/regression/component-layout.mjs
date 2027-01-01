// Run before changing the initial SSR state. Compare structure, not translated
// strings, generated IDs, or how many lines the labels need.
export function controlStructure() {
  const selector =
    'h2,h3,h4,a[href],button,select,input,summary,output,[role="button"]:not(.cg-cell)'
  return [...document.querySelectorAll(selector)].map((el) => [
    el.localName,
    el.className,
    el.getAttribute('type'),
    el.getAttribute('role'),
    el.disabled,
  ])
}

export function checkComponents(pause) {
  const one = (s) => document.querySelector(s)
  const all = (s) => [...document.querySelectorAll(s)]
  function requireRule(valid, message) {
    if (!valid) throw new Error(message)
  }
  for (const el of all('.project,.resume-entry,.slide-entry,.tool-demo')) {
    const style = getComputedStyle(el)
    requireRule(
      style.borderWidth === '1px' && style.borderRadius === '8px',
      el.className + ' must use 1px borders and 8px corners',
    )
  }
  for (const icon of all('.back-to-top svg')) {
    const size = icon.getBoundingClientRect()
    requireRule(
      icon.getAttribute('viewBox') === '0 0 12 12' &&
        icon.querySelector('path')?.getAttribute('stroke-width') === '1.5' &&
        (innerWidth > 880 || (size.width === 14 && size.height === 14)),
      'Inconsistent scroll arrow geometry',
    )
  }
  for (const icon of all('.disclosure-label svg')) {
    const { width, height } = icon.getBoundingClientRect()
    requireRule(
      width === 14 && height === 14 && icon.getAttribute('stroke-width') === '1.4',
      'Inconsistent disclosure icon geometry',
    )
  }
  requireRule(!one('[data-push="NaN"]'), 'Invalid queue insertion color marker')
  const maze = one('.ts-stage svg')
  const view = maze.viewBox.baseVal
  const rect = maze.getBoundingClientRect()
  requireRule(
    rect.width > 0 && Math.abs(rect.height - (rect.width * view.height) / view.width) < 0.5,
    'Timeskip maze must preserve its aspect ratio',
  )
  const scroller = one('.cg-scroller')
  const end = scroller.scrollWidth - scroller.clientWidth
  scroller.scrollLeft = end
  requireRule(
    scroller.clientWidth > 0 &&
      (innerWidth > 560 || end > 0) &&
      Math.abs(scroller.scrollLeft - end) < 1 &&
      window.scrollX === 0,
    'Contributions must scroll inside the graph',
  )
  scroller.scrollLeft = 0

  for (const el of all('.glyph-start,.glyph-end,.glyph-selection')) {
    const interactive = el.matches('.glyph-selection')
    requireRule(
      getComputedStyle(el).userSelect === (interactive ? 'text' : 'none') &&
        el.getAttribute('aria-hidden') === (interactive ? null : 'true'),
      el.className + ' selection or accessibility changed',
    )
  }
  const selected = one('.glyph-selection')
  requireRule(
    selected.textContent &&
      selected.textContent === one('.glyph-start').textContent &&
      selected.textContent === one('.glyph-end').textContent,
    'Glyphflux selection must match both endpoints',
  )

  requireRule(
    !all('[tabindex]').some((el) => el.tabIndex > 0),
    'Positive tabindex changes the reading order',
  )
  requireRule(
    all('.cg-grid [role="button"][tabindex="0"]').length === 1,
    'Contribution grid must have one tab stop',
  )
  for (const el of all('button:enabled,select:enabled,input:enabled,a[href],summary')) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue
    requireRule(
      el.tabIndex >= 0 && !el.closest('[aria-hidden="true"],[inert]'),
      'Unreachable control: ' + el.className,
    )
  }
  // These controls reserve room for the widest value. Compare their boxes
  // synchronously, without starting a clock or waiting for animation frames.
  function stable(label, selector, change, restore) {
    const elements = all(selector)
    const before = elements.map((el) => el.getBoundingClientRect())
    change()
    for (const [i, el] of elements.entries()) {
      const after = el.getBoundingClientRect()
      for (const prop of ['left', 'top', 'width', 'height'])
        requireRule(
          Math.abs(before[i][prop] - after[prop]) < 0.5,
          label + ' shifted ' + selector + ' (' + prop + ')',
        )
    }
    restore()
  }
  function varyText(selector, text, tracked) {
    const node = one(selector).firstChild
    const original = node.data
    requireRule(
      node.nodeType === Node.TEXT_NODE && text && original !== text,
      'Missing sample for ' + selector,
    )
    stable(
      selector,
      tracked,
      () => {
        node.data = text
      },
      () => {
        node.data = original
      },
    )
  }
  varyText('.glyph-range output', '100%', '.glyph-range input,.glyph-range output')
  varyText('.ts-controls button span', pause, '.ts-controls button,.ts-controls input')
  varyText('.heap-controls button span', pause, '.heap-controls button')
  varyText('.ts-readout b', '1 / 161', '.ts-stage,.ts-controls')
  varyText('.gt-transport output', '14 / 14', '.gt-range')
  for (const group of all('.tool-switch:not(.heap-controls),.project-filters')) {
    const buttons = [...group.querySelectorAll('button')]
    const saved = buttons.map((button) => button.getAttribute('aria-pressed'))
    const apply = (values) => buttons.forEach((el, i) => el.setAttribute('aria-pressed', values[i]))
    for (const [i] of buttons.entries()) {
      stable(
        'Selection',
        group.matches('.tool-switch') ? '.tool-switch button' : '.project-filters button',
        () => apply(buttons.map((_, j) => String(i === j))),
        () => apply(saved),
      )
    }
  }
}
