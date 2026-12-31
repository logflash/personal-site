// Idle callbacks can fire between animation frames. Wait for the entire
// transition (including reversals) before starting unrelated work.
export function afterMorph(start: () => void) {
  const root = document.documentElement
  const active = () => root.hasAttribute('data-font-morph-active')
  if (!active()) {
    start()
    return () => {}
  }
  const observer = new MutationObserver(() => {
    if (active()) return
    observer.disconnect()
    start()
  })
  observer.observe(root, { attributes: true, attributeFilter: ['data-font-morph-active'] })
  return () => observer.disconnect()
}
