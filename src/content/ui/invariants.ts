import type { InvariantText } from '../../lib/displayText'

// Proper names, identifiers and fixed notation shared by every locale.
const labels = {
  name: 'Ian Henriques',
  firstName: 'Ian',
  handle: '@logflash',
  email: 'ian [at] ianlh [dot] com',
  glyphflux: 'Glyphflux',
  pacbotRepo: 'Pacbot-Competition/Pacbot-2',
  navmemo: 'Navmemo',
  navmemoRepo: 'logflash/navmemo',
  navmemoPackage: 'navmemo',
  trainHost: 'trains.test',
  mojilint: 'Mojilint',
  glyphfluxRepo: 'logflash/glyphflux',
  mojilintRepo: 'logflash/mojilint',
  npm: 'npm',
  glyphfluxPackage: 'glyphflux',
  mojilintPackage: 'mojilint',
  languageDeck: 'LLM Architecture Basics',
  slidev: 'Slidev',
  slideRepo: 'logflash/slideshows',
  sleepDeck: 'mmWave Sleep Sensing',
  replay: 'gt-rrweb',
  replayRepo: 'logflash/gt-rrweb',
  upstream: 'generaltranslation/gt',
  celsius: '°C',
  fahrenheit: '°F',
  github: 'GitHub',
  pdf: 'PDF',
  bibtex: 'BibTeX',
  portrait: 'REC · 3:4',
  landscape: 'REC · 16:9',
}
export const invariant = labels as Record<keyof typeof labels, InvariantText>

export const languageNames = {
  en: 'English',
  es: 'Español',
  ja: '日本語',
} as unknown as Record<string, InvariantText>
