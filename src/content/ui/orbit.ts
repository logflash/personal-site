import type { InvariantText } from '../../lib/displayText'

// These are app fixtures and CLI excerpts, independent of the surrounding page locale.
const brand = 'Orbit'
const en = ['Play', 'Pause'] as const
const es = ['Reproducir', 'Pausar'] as const
const ja = ['再生', '一時停止'] as const
const original = '<h1>Orbit</h1>\n<button>Play</button>\n<button>Pause</button>'
const fixed = "<h1>{brand()}</h1>\n<button>{t('play')}</button>\n<button>{t('pause')}</button>"
const diff = 'mojilint diff --base previous.json --patch edit.json'
const apply = 'mojilint apply edit.json'
const edits =
  'add es play "Reproducir"\nadd ja play "再生"\nadd es pause "Pausar"\nadd ja pause "一時停止"'
const example = {
  brand,
  en,
  es,
  ja,
  commands: ['check', 'diff', 'apply'],
  frames: [
    [
      'App.tsx',
      original,
      'mojilint check',
      '[literal] JSX child ← "Orbit"\n[literal] JSX child ← "Play"\n[literal] JSX child ← "Pause"',
    ],
    [
      'App.tsx',
      fixed,
      'mojilint.json',
      '"invariants": ["./messages.ts#brand"],\n"translators": ["./messages.ts#t"]',
    ],
    [
      'en.json',
      '{ "play": "Play", "pause": "Pause" }',
      diff,
      'added pause\n  source "Pause"\n  missing es, ja\nadded play\n  source "Play"\n  missing es, ja',
    ],
    [
      'edit.json',
      '"translations": {\n  "play":  { "es": "", "ja": "" },\n  "pause": { "es": "", "ja": "" }\n}',
    ],
    [
      'edit.json',
      '"translations": {\n  "play": {\n    "es": "Reproducir", "ja": "再生"\n  },\n  "pause": {\n    "es": "Pausar", "ja": "一時停止"\n  }\n}',
    ],
    [apply + ' --dry-run', edits + '\nDry run, 4 edits. No files written.'],
    [apply, edits + '\nApplied 4 edits.'],
    ['App.tsx', fixed, 'mojilint check', 'Mojilint found no unclassified text.'],
  ],
} as const
type Specimen<T> = T extends string ? InvariantText : { readonly [K in keyof T]: Specimen<T[K]> }
export const orbit = example as unknown as Specimen<typeof example>
