import { createFileRoute, Outlet } from '@tanstack/react-router'
import { validateProjectSearch } from '../components/ProjectExplorer'
import { ProjectStarsContext } from '../components/ProjectStarsContext'
import { fetchGitHubStats } from '../lib/githubStats'
import { starsFreshness } from '../lib/githubFreshness'

export const Route = createFileRoute('/$locale_/projects')({
  validateSearch: validateProjectSearch,
  staleTime: starsFreshness,
  preloadStaleTime: starsFreshness,
  loader: () => fetchGitHubStats(),
  component: ProjectsLayout,
})

function ProjectsLayout() {
  const { projectStars } = Route.useLoaderData()
  return (
    <ProjectStarsContext.Provider value={projectStars}>
      <Outlet />
    </ProjectStarsContext.Provider>
  )
}
