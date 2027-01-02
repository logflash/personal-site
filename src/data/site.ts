import { invariant } from '../content/ui/invariants'
import type { SourceText } from '../lib/displayText'
import ui from '../content/ui/labels'
import type { FileRoutesByTo } from '../routeTree.gen'

export type PageDestination = Extract<keyof FileRoutesByTo, `/$locale/${string}`>

// Identity and navigation stay in TypeScript because they are shared by page
// chrome, route metadata, and server loaders. Long-form page copy lives in
// src/content/mdx/*.mdx.
export interface NavItem {
  id: string
  label: SourceText
  returnTo?: PageDestination
  to?: PageDestination
  transition?: string
}

export const SITE_URL = 'https://ianhenriques.com'

export const profile = {
  name: invariant.name,
  handle: invariant.handle,
  githubUser: 'logflash',
  copyrightYear: 2026,
  avatar: '/avatar.png', // 256px — social preview image
}

const pageLinks: NavItem[] = [
  { id: 'resume', label: ui.navigation.resume, to: '/$locale/resume', transition: 'resume-title' },
  {
    id: 'publications',
    label: ui.navigation.publications,
    to: '/$locale/publications',
    transition: 'publications-title',
  },
  {
    id: 'projects',
    label: ui.navigation.projects,
    to: '/$locale/projects',
    transition: 'projects-title',
  },
]

export const morphRoutes = [
  { from: '/$locale/resume', to: '/$locale/resume/general-translation', transition: 'gt-title' },
  ...pageLinks.map(({ to, transition }) => ({
    from: '/$locale',
    to: to!,
    transition: transition!,
  })),
  { from: '/$locale/projects', to: '/$locale/projects/hart-mac', transition: 'hart-mac-title' },
  { from: '/$locale/projects', to: '/$locale/projects/interp', transition: 'interp-title' },
  { from: '/$locale/projects', to: '/$locale/projects/fmri', transition: 'fmri-title' },
  { from: '/$locale/projects', to: '/$locale/projects/timeskip', transition: 'timeskip-title' },
  { from: '/$locale/projects', to: '/$locale/projects/safety', transition: 'safety-title' },
  { from: '/$locale/projects', to: '/$locale/projects/astar', transition: 'astar-title' },
  { from: '/$locale/projects', to: '/$locale/projects/glyphflux', transition: 'glyphflux-title' },
  { from: '/$locale/projects', to: '/$locale/projects/navmemo', transition: 'navmemo-title' },
  { from: '/$locale/projects', to: '/$locale/projects/pacbot', transition: 'pacbot-title' },
  { from: '/$locale/projects', to: '/$locale/projects/pqueue', transition: 'pqueue-title' },
  { from: '/$locale/projects', to: '/$locale/projects/solar', transition: 'solar-title' },
  { from: '/$locale/projects', to: '/$locale/projects/mojilint', transition: 'mojilint-title' },
  { from: '/$locale/projects', to: '/$locale/projects/gt-rrweb', transition: 'gt-rrweb-title' },
  { from: '/$locale/projects', to: '/$locale/projects/slideshows', transition: 'slideshows-title' },
]

export const navItems: NavItem[] = [
  { id: 'home', label: ui.navigation.home },
  ...pageLinks,
  { id: 'contact', label: ui.navigation.contact },
]

const resumeNavItems: NavItem[] = [
  { id: 'home', label: ui.navigation.home },
  { id: 'education', label: ui.navigation.education },
  { id: 'experience', label: ui.navigation.experience },
  { id: 'skills', label: ui.navigation.skills },
]

export function pageNavItems(pathname: string): NavItem[] | undefined {
  const page = pathname.replace(/\/$/, '').split('/').at(-1)
  if (page === 'resume') return resumeNavItems
  if (page === 'general-translation')
    return [
      { id: 'resume', label: ui.navigation.resume, returnTo: '/$locale/resume' },
      { id: 'slides', label: ui.gt.slides },
      { id: 'lottie', label: ui.gt.lottie },
      { id: 'replay', label: ui.gt.replay },
    ]
  if (
    page === 'safety' ||
    page === 'astar' ||
    page === 'timeskip' ||
    page === 'fmri' ||
    page === 'hart-mac' ||
    page === 'interp'
  )
    return [
      { id: 'projects', label: ui.navigation.projects, returnTo: '/$locale/projects' },
      { id: 'approach', label: ui.navigation.approach },
      { id: 'evaluation', label: ui.navigation.evaluation },
      { id: 'code', label: ui.slides.code },
    ]
  if (page === 'pqueue')
    return [
      { id: 'projects', label: ui.navigation.projects, returnTo: '/$locale/projects' },
      { id: 'design', label: ui.pqueue.designTitle },
      { id: 'performance', label: ui.pqueue.performance },
      { id: 'code', label: ui.slides.code },
    ]
  if (page === 'pacbot' || page === 'solar')
    return [
      { id: 'projects', label: ui.navigation.projects, returnTo: '/$locale/projects' },
      ...(page === 'solar'
        ? [
            { id: 'schematic', label: ui.solar.hardware },
            { id: 'breadboard', label: ui.solar.board },
            { id: 'validation', label: ui.solar.bench },
          ]
        : [
            { id: 'architecture', label: ui.pacbot.architecture },
            { id: 'code', label: ui.slides.code },
          ]),
    ]
  if (page === 'gt-rrweb' || page === 'glyphflux' || page === 'mojilint' || page === 'navmemo')
    return [
      { id: 'projects', label: ui.navigation.projects, returnTo: '/$locale/projects' },
      { id: 'demo', label: ui.walkthrough.demo },
      { id: 'features', label: ui.walkthrough.features },
      { id: 'code', label: ui.slides.code },
    ]
  if (page === 'slideshows')
    return [
      { id: 'projects', label: ui.navigation.projects, returnTo: '/$locale/projects' },
      { id: 'decks', label: ui.slides.decks },
      { id: 'template', label: ui.slides.template },
      { id: 'code', label: ui.slides.code },
    ]
  const current = [...pageLinks, { id: 'not-found', label: ui.navigation.notFound }].find(
    (item) => item.id === page,
  )
  if (current)
    return [
      { id: 'home', label: ui.navigation.home },
      { id: current.id, label: current.label },
    ]
}

// The mobile pill nav omits Home: the top bar isn't sticky, so a back-to-top
// pill would only be tappable when already at the top.
export const mobileNavItems: NavItem[] = navItems.filter((item) => item.id !== 'home')
