import type { InvariantText } from '../lib/displayText'
import ui from '../content/ui/labels'
import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useState,
  type ReactElement,
} from 'react'
import { afterMorph } from '../lib/afterMorph'
import { getRouteApi } from '@tanstack/react-router'
import { useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'

const topics = [
  { id: 'all', label: ui.projects.all },
  { id: 'ml-robotics', label: ui.projects.mlRobotics },
  { id: 'systems', label: ui.projects.systems },
  { id: 'tooling', label: ui.projects.tooling },
] as const
// Wrap the filters in pairs when the translated labels don't fit on one line.
const topicPairs = [topics.slice(0, 2), topics.slice(2)]
type Topic = (typeof topics)[number]['id']
export type ProjectTopic = Exclude<Topic, 'all'>

export function validateProjectSearch(search: Record<string, unknown>) {
  const topic = topics.find(({ id }) => id === search.topic)?.id
  return { topic: topic === 'all' ? undefined : topic }
}

const projectsRoute = getRouteApi('/$locale_/projects')
const TopicContext = createContext('all')
export const ProjectPreload = createContext<'intent' | 'viewport'>('viewport')
type ProjectElement = ReactElement<{ topic: ProjectTopic }>
const matches = (project: ProjectElement, topic: string) =>
  topic === 'all' || project.props.topic === topic

export function ProjectExplorer({ children }: { children: ReactElement | ReactElement[] }) {
  const gt = useTranslate()
  // Several cards can enter the viewport together while the title moves.
  // Keep explicit intent responsive, then preload the visible routes.
  const [preload, setPreload] = useState<'intent' | 'viewport'>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.hasAttribute('data-font-morph-active')
      ? 'intent'
      : 'viewport',
  )
  useEffect(() => {
    if (preload === 'intent') return afterMorph(() => setPreload('viewport'))
  }, [preload])
  const { topic = 'all' } = projectsRoute.useSearch()
  const navigate = projectsRoute.useNavigate()
  const setTopic = (next: Topic) => {
    if (next === topic) return
    void navigate({
      search: (previous) => ({ ...previous, topic: next === 'all' ? undefined : next }),
      viewTransition:
        CSS.supports('view-transition-name: match-element') &&
        CSS.supports('selector(:active-view-transition-type(filter-projects))') &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? { types: ['filter-projects'] }
          : false,
      resetScroll: false,
      hashScrollIntoView: false,
    })
  }
  const groups = Children.toArray(children).filter(isValidElement) as ReactElement<{
    children: ReactElement | ReactElement[]
  }>[]
  const projects = groups.flatMap(
    (group) => Children.toArray(group.props.children).filter(isValidElement) as ProjectElement[],
  )
  const count = projects.filter((project) => matches(project, topic)).length
  return (
    <TopicContext.Provider value={topic}>
      <div className="project-explorer">
        <div className="project-filters" role="group" aria-label={gt(ui.projects.filter)}>
          {topicPairs.map((pair, index) => (
            <div className="project-filter-pair" key={index}>
              {pair.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  data-project-topic={id === 'all' ? undefined : id}
                  aria-pressed={topic === id}
                  onClick={() => setTopic(id)}
                >
                  <span data-_gt-hash={translationHash(label)}>{gt(label)}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <p className="project-count" role="status" aria-live="polite" aria-atomic="true">
          <span data-_gt-hash={translationHash(ui.navigation.projects)}>
            {gt(ui.navigation.projects)}
          </span>{' '}
          · {count} / {projects.length}
        </p>
        <ProjectPreload.Provider value={preload}>{children}</ProjectPreload.Provider>
      </div>
    </TopicContext.Provider>
  )
}

export function ProjectGroup({
  year,
  children,
}: {
  year: InvariantText
  children: ReactElement | ReactElement[]
}) {
  const topic = useContext(TopicContext)
  const projects = Children.toArray(children).filter(isValidElement) as ProjectElement[]
  // DOM visibility is deliberately explicit: rrweb can reproduce filtering
  // without running React, and hidden groups keep their authored year order.
  return (
    <div className="project-group" hidden={!projects.some((project) => matches(project, topic))}>
      <h3>{year}</h3>
      <div className="stack">
        {projects.map((project, index) => (
          <div key={project.key ?? index} hidden={!matches(project, topic)}>
            {project}
          </div>
        ))}
      </div>
    </div>
  )
}
