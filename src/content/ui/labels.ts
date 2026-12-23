import type { ContextualMessage, SourceText } from '../../lib/displayText'

const messages = {
  navigation: {
    home: 'Home',
    resume: 'Resume',
    publications: 'Publications',
    projects: 'Projects',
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
    all: 'All projects',
    learning: 'Machine learning',
    robotics: 'Robotics',
    systems: 'Tools & systems',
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
