// Playwright sends this function to the browser. Limit these checks to the
// fixture's named roles (e.g. purple is intentional in the contribution graph).
export async function checkPresentation() {
  const compact = innerWidth <= 880
  const one = (selector) => document.querySelector(selector)
  const all = (selector) => [...document.querySelectorAll(selector)]
  const box = (el) => el.getBoundingClientRect()
  const header = compact ? '.mobile-header ' : '.side-footer '
  const root = document.documentElement
  function expect(ok, message) {
    if (!ok) throw new Error(message)
  }
  function centered(selector, axis) {
    const el = one(selector)
    const a = box(el),
      b = box(el.parentElement)
    const delta =
      axis === 'x' ? a.left + a.right - b.left - b.right : a.top + a.bottom - b.top - b.bottom
    expect(Math.abs(delta) < 2, selector + ' is off-center on ' + axis + ' by ' + delta / 2 + 'px')
  }
  function type(selector, token, size) {
    const family = getComputedStyle(root)
      .getPropertyValue('--font-' + token)
      .split(',')[0]
      .replace(/['"]/g, '')
      .trim()
    const style = getComputedStyle(one(selector))
    const available = [...document.fonts].some((face) => {
      if (face.family.replace(/['"]/g, '') !== family || face.status !== 'loaded') return false
      const [lo, hi = lo] = face.weight.split(' ').map(Number)
      return lo <= Number(style.fontWeight) && Number(style.fontWeight) <= hi
    })
    expect(available, selector + ' missing local face for ' + family + ' ' + style.fontWeight)
    expect(
      style.fontFamily.split(',')[0].replace(/['"]/g, '') === family &&
        style.fontSize === size + 'px',
      selector + ' should use ' + family + ' at ' + size + 'px, got ' + style.font,
    )
  }
  type('.h-row h2', 'serif', compact ? 20 : 23)
  type('.resume-page .h-row h3', 'sans', 16)
  type('.walkthrough li code', 'mono', 13)
  type('.heap-signal span', 'mono', 11.5)
  type('.slide-entry small', 'mono', 12)
  type('.contact-row .label', 'mono', compact ? 11 : 12)
  for (const el of all('.walkthrough h4')) {
    const body = getComputedStyle(el.nextElementSibling),
      title = getComputedStyle(el)
    expect(
      title.fontSize === body.fontSize &&
        title.fontFamily === body.fontFamily &&
        title.fontWeight === '600',
      el.closest('.walkthrough').className + ' subheading should match body type at weight 600',
    )
  }
  if (!compact) {
    for (const hash of all('.hash')) {
      const title = box(hash.nextElementSibling)
      expect(
        Math.abs(box(hash).bottom - title.bottom) < 1 &&
          Math.abs(title.left - box(hash).right - 8) < 1,
        'Misaligned hash at ' + hash.nextElementSibling.textContent,
      )
    }
  } else {
    for (const el of all(
      '.mobile-header .theme-toggle, .mobile-header .locale-switcher-trigger, .project-filters button, .quick-links a',
    )) {
      expect(
        box(el).height >= 44 &&
          (el.closest('.project-filters')
            ? parseFloat(getComputedStyle(el).paddingInlineStart) >= 13 &&
              parseFloat(getComputedStyle(el).paddingInlineEnd) >= 13
            : box(el).width >= 44),
        el.className + ' ' + el.textContent + ' needs a 44px target or a full-height padded filter',
      )
    }
    const arrow = one('.back-to-top')
    const hit = getComputedStyle(arrow, '::after')
    expect(
      hit.content !== 'none' &&
        box(arrow).width - parseFloat(hit.left) - parseFloat(hit.right) >= 44 &&
        box(arrow).height - parseFloat(hit.top) - parseFloat(hit.bottom) >= 44,
      'Small scroll arrow hit area',
    )
    for (const axis of ['x', 'y']) centered('.back-to-top svg', axis)
  }

  const cards = all('.project')
  const details = one('.resume-copy .resume-entry')
  const logo = box(one('.resume-entry-logo'))
  const summary = box(details.firstElementChild)
  details.open = true
  expect(
    box(details).height > summary.height + 2 &&
      box(details.firstElementChild).height === summary.height &&
      box(one('.resume-entry-logo')).left === logo.left,
    'Opening a résumé entry must keep its summary in place',
  )
  details.open = false
  const trigger = one(header + '.locale-switcher-trigger')
  const toggle = one(header + '.theme-toggle')
  const toggleLeft = box(toggle).left
  root.toggleAttribute('data-native-locale-picker', true)
  const native = box(one(header + '.locale-switcher-native'))
  expect(
    native.width > 0 &&
      (!compact || native.height >= 44) &&
      !box(trigger).width &&
      box(toggle).left === toggleLeft,
    'Native locale selector changed the header layout',
  )
  root.removeAttribute('data-native-locale-picker')
  const tracked = all(
    'main, .h-row, .quick-links, .project, .resume-entry, .slide-entry, .locale-switcher, .contact-row, .publication-entry, .tool-demo, button, select, input, output, summary',
  )
  const original = tracked.map(box)
  // Only normal-sized text directly on the solid page background.
  function luminance(color) {
    const channels = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
    expect(channels, 'Expected opaque sRGB color, got ' + color)
    const [r, g, b] = channels.slice(1).map((channel) => {
      const v = Number(channel) / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const filterFills = {}
  for (const theme of ['light', 'dark']) {
    root.dataset.theme = theme
    const selector = header + '.theme-icon-' + (theme === 'dark' ? 'sun' : 'moon')
    const icon = one(selector)
    expect(
      icon.matches('svg[aria-hidden="true"][viewBox="0 0 16 16"]') &&
        box(icon).width === 16 &&
        box(icon).height === 16 &&
        getComputedStyle(icon.querySelector('path')).strokeWidth === '1.4px' &&
        [...toggle.querySelectorAll('svg')].filter((el) => box(el).width).length === 1 &&
        !toggle.textContent.trim() &&
        toggle.getAttribute('aria-label'),
      theme + ' theme toggle needs one visible 16px icon and a localized name',
    )
    for (const axis of ['x', 'y']) centered(selector, axis)
    const bg = luminance(getComputedStyle(document.body).backgroundColor)
    for (const selector of [
      '.intro',
      '.contact-row a',
      '.contact-row .label',
      '.walkthrough p',
      '.slide-entry small',
    ]) {
      const fg = luminance(getComputedStyle(one(selector)).color)
      const ratio = (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05)
      expect(ratio >= 4.5, theme + ' ' + selector + ' contrast ' + ratio.toFixed(2) + ' below 4.5')
    }
    const accent = getComputedStyle(root).getPropertyValue('--acc').trim()
    const rgb = (hex) =>
      'rgb(' +
      hex
        .slice(1)
        .match(/../g)
        .map((pair) => parseInt(pair, 16))
        .join(', ') +
      ')'
    const colors =
      theme === 'light' ? ['#295cee', '#00a7b7', '#e9ad00'] : ['#5c80cd', '#08949e', '#ab850e']
    for (const [index, card] of cards.entries()) {
      expect(
        getComputedStyle(card).borderTopColor === rgb(colors[index]),
        theme + ' ' + card.dataset.projectTopic + ' card border',
      )
    }
    filterFills[theme] = {}
    for (const button of all('.project-filters button')) {
      const pressed = button.getAttribute('aria-pressed')
      button.setAttribute('aria-pressed', 'true')
      const css = getComputedStyle(button)
      filterFills[theme][button.dataset.projectTopic ?? 'all'] = css.backgroundColor
      const card = cards.find((c) => c.dataset.projectTopic === button.dataset.projectTopic)
      expect(
        (!button.dataset.projectTopic ||
          css.borderTopColor === getComputedStyle(card).borderTopColor) &&
          css.backgroundColor !== rgb(accent) &&
          css.color !== rgb(accent),
        theme + ' selected filter should keep its category border and avoid the site accent',
      )
      button.setAttribute('aria-pressed', pressed)
    }
    for (const el of all('.quick-links a,.contact-row a,.project .item-name')) {
      expect(
        getComputedStyle(el).color === rgb(accent),
        theme + ' link lost accent: ' + el.textContent,
      )
    }
    for (const el of all(
      '.intro,.item-desc,.walkthrough p,.project-filters button,.h-row h2,.h-row h3',
    )) {
      expect(
        getComputedStyle(el).color !== rgb(accent),
        theme + ' unexpected accent on ' + el.textContent,
      )
    }
    for (const [i, el] of tracked.entries()) {
      const current = box(el)
      for (const k of ['x', 'y', 'width', 'height'])
        expect(
          Math.abs(current[k] - original[i][k]) < 0.5,
          theme + ' changed ' + el.localName + '.' + el.className + ' ' + k,
        )
    }
  }
  delete root.dataset.theme

  // Simulate text-only overrides. Read all base sizes before making any
  // changes so nested elements don't compound the multiplier.
  const text = all('body :not(svg *)').filter((el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
  )
  const sizes = text.map((el) => parseFloat(getComputedStyle(el).fontSize))
  for (const scale of [1, 0.85, 1.25]) {
    if (scale !== 1)
      text.forEach((el, i) => {
        el.style.fontSize = sizes[i] * scale + 'px'
      })
    await document.fonts.ready
    const menu = box(one(header + '.locale-switcher-options'))
    expect(
      menu.width &&
        menu.left >= 0 &&
        menu.right <= innerWidth &&
        menu.top >= 0 &&
        menu.bottom <= innerHeight,
      'Locale menu outside viewport at ' + scale,
    )
    expect(document.documentElement.scrollWidth <= innerWidth, 'Horizontal overflow at ' + scale)
    if (compact)
      expect(
        box(one('.name')).right <= box(trigger).left,
        'Header text overlaps locale selector at ' + scale,
      )
    const range = document.createRange()
    for (const el of all(
      header +
        '.locale-switcher-option, .project-filters button, .h-link, .contact-row > *, .slide-entry h2, .item-name',
    )) {
      range.selectNodeContents(el)
      const bounds = box(el)
      for (const line of range.getClientRects()) {
        expect(
          line.left >= bounds.left - 1 && line.right <= bounds.right + 1,
          'Text outside ' + el.className + ' at ' + scale,
        )
      }
    }
    for (const el of all(
      header +
        '.locale-switcher-option, .project-filters button, .item-name, .contact-row > *, .slide-entry h2, .resume-entry-overview, .h-link',
    )) {
      if (el.clientWidth)
        expect(
          el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
          'Clipped ' + el.textContent + ' at ' + scale,
        )
    }
  }
  for (const el of text) el.style.removeProperty('font-size')
  return filterFills
}
