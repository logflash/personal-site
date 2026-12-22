import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'
import { Copyright } from './Copyright'
import { Identity } from './Identity'
import { LocaleSwitcher } from './LocaleSwitcher'
import { NavLinks } from './NavLinks'
import { ThemeToggle } from './ThemeToggle'

interface SidebarProps {
  onToggleTheme: () => void
  suppressLocaleInteraction?: boolean
}

/**
 * Desktop-only sidebar. The highlighted item follows the hash route (clicks
 * only — never scroll position); no hash means Home.
 */
export function Sidebar({ onToggleTheme, suppressLocaleInteraction }: SidebarProps) {
  const gt = useTranslate()
  return (
    <aside className="sidebar">
      <div className="identity">
        <Identity />
      </div>
      <nav className="side-nav" aria-label={gt(ui.navigation.primary)}>
        <NavLinks />
      </nav>
      <div className="side-spacer" />
      <div className="side-footer">
        <Copyright />
        <span className="footer-controls">
          <LocaleSwitcher suppressInteraction={suppressLocaleInteraction} />
          <ThemeToggle onToggle={onToggleTheme} />
        </span>
      </div>
    </aside>
  )
}
