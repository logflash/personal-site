import { readdirSync } from 'node:fs'
import { defineConfig } from './repos/mojilint/src/index'
import gt from './repos/mojilint/plugins/gt/src/index'
import glossary from './src/content/ui/glossary'

export default defineConfig({
  review: { memory: true, glossary },
  attributes: ['frameTitle'],
  plugins: [
    gt({ content: ['src/content'], restrictImports: true, allowedImports: ['gt-i18n/internal'] }),
  ],
  extraFiles: readdirSync(new URL('./resume/', import.meta.url))
    .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js'))
    .map((name) => 'resume/' + name),
  exclude: ['src/generated', 'src/routeTree.gen.ts'],
  typed: {
    module: 'src/lib/displayText.ts',
    source: 'SourceText',
    display: 'DisplayText',
    origins: {
      SourceText: ['src/components/MdxContent.tsx', 'src/content/ui/labels.ts'],
      LocalizedText: ['src/lib/i18n.tsx', 'src/lib/seo.ts', 'src/lib/contributionLabels.ts'],
      InvariantText: [
        'src/content/ui/invariants.ts',
        'src/content/ui/orbit.ts',
        'src/lib/sanitizeDisplayPath.ts',
        'src/lib/forecastFrame.ts',
        'src/components/MdxContent.tsx',
        'src/components/PublicationAuthors.tsx',
        'src/components/PublicationTools.tsx',
        'src/components/ContributionGraph.tsx',
        'src/components/MobileTopBar.tsx',
      ],
    },
    sourceProps: { Copy: ['text'], TrainLabel: ['text'] },
    textMaps: ['labels'],
    metadataFields: ['jobTitle'],
    scriptFiles: ['src/routes/__root.tsx'],
    trustedElements: [
      { file: 'src/routes/__root.tsx', expression: 'children', type: 'ReactElement' },
    ],
    metadataExclusions: ['resume', 'src/content/ui/labels.ts'],
    css: ['src/**/*.css'],
  },
})
