import type { ContextualMessage, SourceText } from '../../lib/displayText'

const messages = {
  navigation: {
    home: 'Home',
    resume: 'Resume',
    publications: 'Publications',
    projects: 'Projects',
    slideshows: 'Slideshows',
    contact: 'Contact',
    education: 'Education',
    experience: 'Experience',
    skills: 'Skills',
    notFound: 'Not Found',
    primary: 'Primary',
    language: 'Language',
    skip: 'Skip to content',
    backToTop: 'Back to top',
    theme: 'Toggle theme',
  },
  navmemo: {
    lead: { text: 'I developed', context: 'introduce Navmemo and its purpose' },
    intro: 'to remember where readers left off as they navigate between pages or switch languages.',
    guide:
      'Try the mini browser below. Expand a train’s stops and switch languages, or open a train and use the back arrow. Watch which train stays in view and which stops stay open.',
    forward: 'Forward',
    browser: 'Train browser',
    translated:
      'The timetable changed languages. The same departures and open stops stayed in view.',
    session: 'Optional session storage keeps your place across reloads in the same tab.',
    visit: 'Back and Forward restore each visit separately, even for the same URL.',
    panels: 'Navmemo restores filters and open panels before it scrolls.',
    anchor: 'Stable IDs keep the same item in view when new rows appear above it.',
    site: 'I pair translated pages so Navmemo can find the same section even when the text wraps differently.',
    remember:
      'Select a train name to see its route. The arrows above revisit earlier or later pages.',
    departures: 'Departures',
    airport: 'Airport Express',
    local: 'Harbor Local',
    park: 'Park Street',
    central: 'Central Station',
    museum: 'Museum Square',
    airportStop: 'Airport',
    stops: 'Stops',
    return: 'Back to departures',
    added: 'A 10:15 train was added.',
    route:
      'The toolbar’s back arrow revisits the timetable. The link above the route adds a new visit to history. Both restore the scroll position and open stops.',
    restored:
      'Navmemo kept the same part of the timetable in view, even with the extra 10:15 train.',
    newTrain: 'New',
  },
  tools: {
    progress: 'Font transition',
    instrument:
      'I register brand() as fixed and t() as the translation function. Orbit stays out of the translation files.',
    empty: 'The patch contains only the two new labels, with space for each translation.',
    filled: 'I enter the Spanish and Japanese translations in the patch.',
    dry: 'A dry run previews the changes without writing to either file.',
    verified: 'The check passes. Switch languages to see the translated controls.',
    next: 'Next',
    back: 'Back',
    restart: 'Start over',
    developed: 'I developed',
    glyphEnd: 'to morph text between fonts during page transitions.',
    glyphGuide: 'Drag the slider or switch fonts mid-animation.',
    sans: 'Sans serif',
    serif: 'Serif',
    geometry: 'At build time, Glyphflux matches the outlines of each letter across fonts.',
    motion: 'A new click redirects the motion from its current position.',
    site: 'The heading above uses the same animation when you open this page from Projects.',
    built: 'I built',
    mojiEnd: 'to catch untranslated text and update just the translations affected by my edits.',
    trace: 'Mojilint traces text through TypeScript and JSX to find where it came from.',
    classify: 'requires all visible text to be marked as localizable or invariant.',
    changes: 'shows which localizable strings changed and need review.',
    replace: 'lets me replace just the outdated translations in a single patch.',
    source: 'Source code, examples, and tests.',
    versions: 'Installation and published versions.',
    mojiGuide: 'I’ll use Mojilint to translate the controls in Orbit, a small animation app.',
    check: 'Mojilint flags the app name and both button labels as hardcoded text.',
    diff: 'I mark Orbit as a brand and move the buttons into en.json. Mojilint lists the missing translations.',
    apply:
      'I fill in the four translations. Mojilint saves them to es.json and ja.json. Try switching languages.',
  },
  walkthrough: {
    intro: 'I created',
    introEnd: 'at General Translation to automatically internationalize product demos.',
    demo: 'Demo',
    features: 'Features',
    guide: 'Record a few changes to the forecast, then replay them in another language.',
    forecast: 'Weather forecast',
    boston: 'Boston',
    madrid: 'Madrid',
    tokyo: 'Tokyo',
    rain: 'Light rain',
    sun: 'Sunny',
    cloud: 'Partly cloudy',
    again: 'Record again',
    preparing: 'Preparing…',
    failed: 'Couldn’t load the demo. Please try again.',
    local:
      'The replay uses the same translations as the site. You can switch languages mid-replay.',
    pointer: 'When a translation moves a button, the cursor follows it.',
    avatar:
      'Holding my avatar in the top left starts the site-wide recorder I built with gt-rrweb.',
    fork: 'My fork adds support for Glyphflux transitions and synchronized scrolling.',
    upstream: 'The General Translation monorepo, where I originally developed gt-rrweb.',
  },
  slides: {
    credit: 'I designed and animated these presentations using',
    creditEnd: ' and custom Vue components.',
    language:
      'A review of the design choices that have shaped modern LLM architectures, from residuals and self-attention to GQA and MoE.',
    sleep:
      'An overview of a new pipeline I developed and validated, to recover multiple sleepers’ breathing and heartbeats from radar.',
    languageCount: '21 slides',
    sleepCount: '12 slides',
    decks: 'Decks',
    template: 'Template',
    example: 'How long is a typical wait?',
    preview: 'Try the four-slide example I use as a starting point for new presentations.',
    code: 'Code',
    customize: 'To make your own deck, copy the template and edit slides.md.',
  },
  identity: {
    pronunciation: '/ˈiːən hɛnˈriːkɛs/',
  },
  actions: {
    hide: 'Hide details',
    typeface: 'Change typeface',
  },
  about: {
    title: 'About this site',
    transitions: 'Smooth view transitions',
    demo: 'Watch the fonts of headings smoothly morph and glide as you navigate this site.',
    replay: 'A site you can replay',
    record: 'Record a short visit, then replay it in English, Spanish, or Japanese with gt-rrweb.',
  },
  recording: {
    /** @context Start capturing interactions on this page for replay. No audio or video. */
    start: 'Start recording',
    stop: 'Stop recording',
    open: 'Open recording',
    invalid: 'Invalid recording file',
    replay: 'Recording replay',
    close: 'Close replay',
    loading: 'Loading replay',
  },
  publication: {
    citation: 'Citation',
    copyCitation: 'Copy citation',
    copyBibtex: 'Copy BibTeX',
    copyLink: 'Copy link',
    copied: 'Copied!',
    manual: 'Select and copy the text below',
  },
  projects: {
    filter: 'Filter projects',
    all: 'All',
    mlRobotics: 'ML + Robotics',
    systems: 'Systems',
    tooling: 'Tooling',
    stars: 'GitHub stars',
  },
  calendar: {
    label: 'GitHub contribution calendar',
    keyboard: 'Use arrow keys to explore days; Home and End jump to the first and last day.',
    scroll: 'Scroll to see more months',
    one: 'contribution',
    many: 'contributions',
    less: 'less',
    more: 'more',
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  metadata: {
    description:
      'Ian Henriques — Ph.D. student at MIT working on signal-based foundation models for medical applications.',
    jobTitle: 'Ph.D. student',
    missing: 'Page not found',
  },
}

// The sync script registers every leaf in the translation catalog.
// Use { text: 'Record', context: 'verb' } only when a separate GT identity is needed.
type Sources<T> = T extends string | ContextualMessage
  ? SourceText
  : { readonly [K in keyof T]: Sources<T[K]> }
export default messages as unknown as Sources<typeof messages>
