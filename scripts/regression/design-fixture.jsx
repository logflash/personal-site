import React from 'react'
import { translationHash } from '../../src/lib/translationHash'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import { TranslationProvider, useTranslate } from '../../src/lib/i18n'
import ui from '../../src/content/ui/labels'
import { LocaleSwitcher } from '../../src/components/LocaleSwitcher'
import { ThemeToggle } from '../../src/components/ThemeToggle'
import { SectionHeading } from '../../src/components/SectionHeading'
import { ContributionGraph } from '../../src/components/ContributionGraph'
import {
  resumeMdxComponents,
  pageMdxComponents,
  ResourceLink,
} from '../../src/components/MdxContent'
import { GlyphfluxDemo } from '../../src/components/GlyphfluxDemo'
import { Planning } from '../../src/components/Timeskip'
import { PriorityQueueDemo } from '../../src/components/PriorityQueueDemo'
import { Slides } from '../../src/components/TranslationExamples'

const {
  ProjectExplorer,
  ProjectGroup,
  Project,
  ContactRows,
  ContactRow,
  QuickLinks,
  QuickLink,
  PublicationEntry,
  PublicationGroup,
} = pageMdxComponents
const { ResumeEntry } = resumeMdxComponents
const contributions = Array.from({ length: 365 }, (_, i) => ({
  date: new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10),
  count: 1,
}))
const data = { contributions, total: { lastYear: 365 } }
const summaries = Object.fromEntries(contributions.map(({ date }) => [date, date]))

function Controls() {
  return (
    <>
      <LocaleSwitcher />
      <ThemeToggle onToggle={() => {}} />
    </>
  )
}

function Sample({ locale }) {
  const gt = useTranslate()
  const title = gt('Projects')
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="side-spacer" />
        <div className="side-footer">
          ©
          <span className="footer-controls">
            <Controls />
          </span>
        </div>
      </aside>
      <div className="content">
        <div className="mobile-top">
          <header className="mobile-header">
            <div className="identity-link">
              <span className="avatar" />
              <a className="identity-text-link" href="/">
                <span className="who">
                  <span className="name">Ian Henriques</span>
                  <span className="handle">@logflash</span>
                </span>
              </a>
            </div>
            <div className="spacer" />
            <Controls />
          </header>
        </div>
        <main>
          <section id="home" className="section">
            <p className="intro">{title}</p>
          </section>
          <QuickLinks>
            <QuickLink href="/projects" translatedLabel="Projects" />
          </QuickLinks>
          <section id="contact" className="section contact">
            <SectionHeading id="contact" title={gt('Contact')} />
            <ContactRows>
              <ContactRow translatedLabel="email" value="ian [at] ianlh [dot] com" />
              <ContactRow
                label="linkedin"
                value="linkedin.com/in/ian-henriques"
                href="https://www.linkedin.com/in/ian-henriques/"
              />
              <ContactRow label="github" value="logflash" href="https://github.com/logflash" />
            </ContactRows>
          </section>
          <footer className="copyright-mobile">©</footer>
        </main>
        <main className="resume-page">
          <div className="resume-copy">
            <div className="stack">
              <ResourceLink translatedName="Resume" url="/IanResume.pdf" description="Education" />
            </div>
            <SectionHeading level={3} id="education" title={gt('Education')} />
            {['Education', 'Experience'].map((name) => (
              <ResumeEntry
                key={name}
                logo="/logos/resume/mit.svg"
                title={name}
                date="Contact"
                fact="Projects"
              >
                <p>{title}</p>
              </ResumeEntry>
            ))}
          </div>
          <div className="resume-copy walkthrough">
            <ul>
              <li>
                <code>check</code>
              </li>
            </ul>
            <GlyphfluxDemo />
          </div>
          <div className="resume-copy walkthrough heap-page" data-project-topic="systems">
            <PriorityQueueDemo />
          </div>
          <div className="resume-copy walkthrough gt-article">
            <Slides language={locale} choose={() => {}} />
          </div>
          {['swarm', 'safety', 'timeskip'].map((name) => (
            <div key={name} className={'resume-copy walkthrough ' + name + '-page'}>
              <section className="section">
                <p>{title}</p>
                <p>{title}</p>
                <h4>{gt('Approach')}</h4>
                <p>{title}</p>
              </section>
              {name === 'timeskip' && <Planning />}
            </div>
          ))}
          <div className="resume-copy slide-gallery">
            <div className="slide-shelf">
              {[1, 12].map((n) => (
                <article key={n} className="slide-entry">
                  <a className="slide-cover" href="/slides" />
                  <h2>{gt('Slideshows')}</h2>
                  <p>{(gt('Experience') + ' ').repeat(n)}</p>
                  <small>12</small>
                </article>
              ))}
            </div>
          </div>
        </main>
        <main className="collection-page">
          <ProjectExplorer>
            <ProjectGroup year="2026">
              {['ml-robotics', 'systems', 'tooling'].map((topic) => (
                <Project
                  key={topic}
                  topic={topic}
                  translatedName="Projects"
                  description="Experience"
                  languages="Go"
                  color="#00a7b7"
                  url={'https://github.com/logflash/' + topic}
                />
              ))}
            </ProjectGroup>
          </ProjectExplorer>
          <PublicationGroup year="2026">
            {['A', 'B'].map((name) => (
              <PublicationEntry
                key={name}
                name={name}
                venue="Projects"
                description="Experience"
                translatedLabel="Publications"
                url="/paper.pdf"
              />
            ))}
          </PublicationGroup>
          <ContributionGraph data={data} dailySummaries={summaries} />
        </main>
      </div>
    </div>
  )
}

export async function render(locale, translations) {
  const root = createRootRoute()
  const projects = createRoute({ getParentRoute: () => root, path: '$locale_/projects' })
  const router = createRouter({
    routeTree: root.addChildren([projects]),
    history: createMemoryHistory({ initialEntries: ['/' + locale + '/projects'] }),
  })
  await router.load()
  const html = renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <TranslationProvider locale={locale} translations={translations}>
        <Sample locale={locale} />
      </TranslationProvider>
    </RouterContextProvider>,
  )
  return { html, pause: translations[translationHash(ui.pqueue.pause)] }
}
