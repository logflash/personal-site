// Runs in the browser against both the CSS fixture and the real homepage.
export function checkSectionSpacing() {
  const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
  const print = matchMedia('print').matches
  const gap = print ? (12 * 96) / 25.4 : 40
  const gutter = print ? 0 : 22
  function check(name, actual, expected) {
    if (!Number.isFinite(actual) || Math.abs(actual - expected) >= 0.5) {
      throw new Error(`${name}: expected ${expected.toFixed(2)}px, got ${actual.toFixed(2)}px`)
    }
  }
  const contact = rect('#contact')
  const footer = rect('.contact + .copyright-mobile')
  for (const [name, box] of [
    ['Contact', contact],
    ['Copyright', footer],
  ]) {
    check(name + ' left gutter', box.left, gutter)
    check(name + ' right gutter', innerWidth - box.right, gutter)
  }
  // The card edge and the last contact link have less leading than the text
  // above them. Measure from line boxes, accounting for the 1px divider.
  check('Above Home', rect('#home').top - rect('main').top, gap)
  check('Below Home', contact.top - rect('.quick-links').bottom, gap + 6)
  check('Above Contact', rect('#contact .h-row').top - contact.top - 1, gap)
  check('Below Contact', footer.top - rect('.contact-rows').bottom, gap + 5)
  check(
    'Above copyright',
    parseFloat(getComputedStyle(document.querySelector('.copyright-mobile')).paddingTop),
    gap,
  )
}
