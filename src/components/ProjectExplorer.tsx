import type { InvariantText } from '../lib/displayText'
import ui from '../content/ui/labels'
import { Children, createContext, isValidElement, useContext, type ReactElement } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'

const topics = [
  { id: 'all', label: ui.projects.all },
  { id: 'learning', label: ui.projects.learning },
  { id: 'robotics', label: ui.projects.robotics },
  { id: 'systems', label: ui.projects.systems },
] as const
type Topic = (typeof topics)[number]['id']

export function validateProjectSearch(search: Record<string, unknown>) {
  const topic = topics.find(({ id }) => id === search.topic)?.id
  return { topic: topic === 'all' ? undefined : topic }
}

const projectsRoute = getRouteApi('/$locale_/projects')
const TopicContext = createContext('all')
type ProjectElement = ReactElement<{ topics: string }>
const matches = (project: ProjectElement, topic: string) =>
  topic === 'all' || project.props.topics.split(' ').includes(topic)

export function ProjectExplorer({ children }: { children: ReactElement | ReactElement[] }) {
  const gt = useTranslate()
  const { topic = 'all' } = projectsRoute.useSearch()
  const navigate = projectsRoute.useNavigate()
  const setTopic = (next: Topic) => {
    if (next === topic) return
    void navigate({
      search: (previous) => ({ ...previous, topic: next === 'all' ? undefined : next }),
      replace: true,
      hash: true,
      state: true,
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
          {topics.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={topic === id} onClick={() => setTopic(id)}>
              <span data-_gt-hash={translationHash(label)}>{gt(label)}</span>
            </button>
          ))}
        </div>
        <p className="project-count" role="status" aria-live="polite" aria-atomic="true">
          <span data-_gt-hash={translationHash(ui.navigation.projects)}>
            {gt(ui.navigation.projects)}
          </span>{' '}
          · {count} / {projects.length}
        </p>
        {children}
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
