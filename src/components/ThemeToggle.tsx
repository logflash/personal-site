import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'

interface ThemeToggleProps {
  onToggle: () => void
}

export function ThemeToggle({ onToggle }: ThemeToggleProps) {
  const gt = useTranslate()
  return (
    <button
      type="button"
      className="theme-toggle"
      title={gt(ui.navigation.theme)}
      aria-label={gt(ui.navigation.theme)}
      onClick={onToggle}
    >
      <span className="theme-icon theme-icon-sun" aria-hidden="true">
        ☀
      </span>
      <span className="theme-icon theme-icon-moon" aria-hidden="true">
        ☾
      </span>
    </button>
  )
}
