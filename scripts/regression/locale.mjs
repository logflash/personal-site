// Playwright's automatic scroll into view would change the reading position.
// Open the custom menu first so its links capture the current fragment.
export async function switchLocaleInPlace(page, locale) {
  const picker = page.locator('.locale-switcher:visible')
  const native = picker.locator('select')
  if (await native.isVisible()) {
    await native.evaluate((select, value) => {
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }, locale)
  } else {
    await picker.locator('.locale-switcher-trigger').evaluate((button) => button.click())
    await picker.locator('[data-locale="' + locale + '"]').evaluate((link) => link.click())
  }
  await page.waitForFunction((next) => document.documentElement.lang === next, locale)
}
