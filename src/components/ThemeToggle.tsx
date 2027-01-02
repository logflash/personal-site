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
      <svg
        className="theme-icon theme-icon-sun"
        width="16"
        height="16"
        viewBox="0 0 16 16"
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.05 3.05l1.06 1.06m7.78 7.78 1.06 1.06M3.05 12.95l1.06-1.06m7.78-7.78 1.06-1.06" />
      </svg>
      <svg
        className="theme-icon theme-icon-moon"
        width="16"
        height="16"
        viewBox="0 0 16 16"
        aria-hidden="true"
      >
        <path d="M14 9.2A6.2 6.2 0 0 1 6.8 2 6.2 6.2 0 1 0 14 9.2Z" />
      </svg>
    </button>
  )
}
