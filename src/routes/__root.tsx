import {
  HeadContent,
  Scripts,
  createRootRoute,
  redirect,
  useLocation,
  useRouter,
} from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { Analytics } from '@vercel/analytics/react'
import type { GTReplayerBundle } from 'gt-rrweb/replay'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Copy } from '../components/Copy'
import ui from '../content/ui/labels'
import type { ReactElement, ReactNode } from 'react'
import { LazyReplayOverlay, loadReplay } from '../components/LazyReplayOverlay'
import { NotFoundPage } from '../components/NotFoundPage'
import {
  RecordingRuntimeContext,
  type RecordingRequest,
  type RecordingRuntimeControls,
  type RecordingRuntimeStatus,
} from '../hooks/useRecordingRuntime'
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  localeFromPath,
  pathnameForLocale,
} from '../lib/localePath'
import { consumeRecorderRetry, reloadStaleRecorder } from '../lib/recorderRecovery'
import { preferredLocale } from '../lib/preferredLocale'
import {
  CONTRIBUTION_SCROLL_CUE_STORAGE_KEY,
  CONTRIBUTION_WEEK_PITCH_PX,
  INITIAL_RIGHT_REVEAL_PX,
} from '../lib/contributionGraphLayout'
import sizeContributionCellsSource from '../lib/sizeContributionCells.ts?raw'
import { requestBypassesCache } from '../lib/contributionSession'
import { CSP_NONCE_META_SELECTOR, TRUSTED_TYPES_BOOT_SCRIPT } from '../lib/security'
import { pageStructuredData } from '../lib/seo'
import { TranslationProvider } from '../lib/i18n'
import loadTranslations, { loadPageTranslations } from '../loadTranslations'
import '../styles/global.css'
import { FONT_MORPH_CAUSE_STORAGE_KEY } from '../lib/fontMorphCause'
import { useRouteFocus } from '../hooks/useRouteFocus'
import { usePageMemory } from '../hooks/usePageMemory'
import { useHistoryFontMorph } from '../hooks/useFontMorphNavigation'
import { THEME_BOOT_SCRIPT } from '../lib/theme'
import { LOCALE_PICKER_BOOT_SCRIPT } from '../lib/localePicker'
import { PAGE_MEMORY_KEY, READING_RESTORE_BOOT_SCRIPT } from '../lib/pageMemory'
import { SCROLL_STATE_BOOT_SCRIPT } from '../lib/pageScroll'
import readingAssetsSource from '../lib/readingAssets.ts?raw'
import publicationAuthorsSource from '../lib/publicationAuthors.ts?raw'
import { glyphfluxPreloadsByLocale } from '../generated/glyphfluxManifests'

type RecordingRuntimeComponent =
  (typeof import('../components/RecordingRuntime'))['RecordingRuntime']

// Applies client-only display state before CSS and the first paint. A fragment
// load must be instant; normal hash navigation becomes smooth after hydration.
// Touch mode stays latched because some phone browsers report hover capability
// even though finger taps leave :hover styles stuck on screen.
const DISPLAY_BOOT_SCRIPT = `${THEME_BOOT_SCRIPT};${LOCALE_PICKER_BOOT_SCRIPT};${SCROLL_STATE_BOOT_SCRIPT};addEventListener('touchstart',()=>document.documentElement.classList.add('touch'),{once:true,passive:true});const setActiveSection=()=>{const parts=location.pathname.split('/').filter(Boolean);let section=['resume','publications','projects'].includes(parts[1])?parts[1]:parts.length===1?'home':'not-found';try{section=decodeURIComponent(location.hash.slice(1))||section}catch(e){}document.documentElement.dataset.activeSection=section};setActiveSection();addEventListener('hashchange',setActiveSection);document.documentElement.dataset.initialScroll='';if(location.hash){document.documentElement.dataset.initialHash='';document.documentElement.dataset.initialHashTarget=location.hash;history.scrollRestoration='manual';setTimeout(()=>document.documentElement.removeAttribute('data-initial-hash'),5000)}`

// Reveal résumés after logo decoding and publications after fitting author
// names with the final font metrics, including loads without a hash.
const PAGE_ASSETS_BOOT_SCRIPT = `if(/^\\/(en|es|ja)\\/(resume|publications)\\/?$/.test(location.pathname))document.documentElement.dataset.initialAssets=''`

// Use the authored source, not Function.toString(): the server and client
// bundles minify differently, but hydration must see identical script text.
const READING_ASSETS_READY_SCRIPT = `(${readingAssetsSource.replace(/^export /m, '')})()`
const FIT_PUBLICATION_AUTHORS_SCRIPT = `(${publicationAuthorsSource.replace(/^export /m, '')})()`

// Runs synchronously after the server-rendered sections have been parsed but
// before the client bundle or first visible paint. It positions both scroll
// axes that have non-default starting points. Fragment loads wait for the
// actual font metrics and open any enclosing disclosures before revealing.
// Reloads reuse only the graph offset from the existing history snapshot.
// Read it here, while the graph is still hidden, rather than after hydration.
// This also works when the client bundle is slow or fails to load entirely.
const INITIAL_LAYOUT_SCRIPT = `(()=>{
  let graphX;
  try {
    if(document.querySelector('.cg-scroller')&&performance.getEntriesByType('navigation')[0]?.type==='reload') {
      const memory=JSON.parse(sessionStorage.getItem('${PAGE_MEMORY_KEY}')||'null');
      graphX=memory?.entries?.[history.state?.__TSR_key??location.pathname]?.position?.graphX;
    }
  } catch {}
  try {
    document.querySelectorAll('.cg-scroller').forEach((scroller)=>{
      (${sizeContributionCellsSource.replace(/^export /m, '')})(${CONTRIBUTION_WEEK_PITCH_PX});
      const max=Math.max(0,scroller.scrollWidth-scroller.clientWidth);
      scroller.scrollLeft=Number.isFinite(graphX)?Math.max(0,Math.min(max,graphX)):Math.max(0,max-${INITIAL_RIGHT_REVEAL_PX});
      if(max>1&&scroller.scrollLeft>=max-1) document.documentElement.dataset.contributionScrollCueDismissed='';
    });
  } finally {
    document.documentElement.removeAttribute('data-initial-scroll');
  }
})();(()=>{
  const root=document.documentElement;
  const assetsReady=${READING_ASSETS_READY_SCRIPT};
  assetsReady.then(()=>{
    ${FIT_PUBLICATION_AUTHORS_SCRIPT};
    root.removeAttribute('data-initial-assets');
  });
  // Projects filters are rendered from the URL. The server layout is already
  // usable on Back, so position it before paint without waiting for hydration.
  // Page memory still refines the anchor once the final font metrics are ready.
  if(root.hasAttribute('data-initial-reading')&&document.querySelector('.project-explorer')) {
    try {
      const memory=JSON.parse(sessionStorage.getItem('${PAGE_MEMORY_KEY}')||'null');
      const position=memory?.entries?.[history.state?.__TSR_key]?.position;
      if(Number.isFinite(position?.y)&&!position.section) {
        scrollTo({top:position.atBottom?root.scrollHeight:position.y,behavior:'instant'});
        dispatchEvent(new Event('site:scroll-positioned'));
        root.removeAttribute('data-initial-reading');
        root.removeAttribute('data-initial-hash');
      }
    } catch {}
  }
  if(!root.hasAttribute('data-initial-hash')) return;
  const hash=location.hash;
  const reveal=()=>root.removeAttribute('data-initial-hash');
  // Locale restoration owns its remembered position, which may differ from
  // the URL's section. Never race it with a second asynchronous anchor jump.
  if(root.hasAttribute('data-initial-reading')) { reveal(); return; }
  let target;
  try { target=document.getElementById(decodeURIComponent(hash.slice(1))); }
  catch { reveal(); return; }
  if(!target&&hash!=='#home') { reveal(); return; }
  for(let node=target;node;node=node.parentElement) {
    if(node instanceof HTMLDetailsElement) node.open=true;
  }
  const position=()=>{
    if(hash==='#home') scrollTo({top:0,behavior:'instant'});
    else target.scrollIntoView({behavior:'instant'});
    dispatchEvent(new Event('site:scroll-positioned'));
  };
  // Establish controls before measuring final font layout. Both passes are
  // hidden; hydration is not needed to make this server-rendered page usable.
  position();
  root.getBoundingClientRect();
  // Opening a disclosure can introduce additional fonts into the layout.
  Promise.all([assetsReady,document.fonts.ready]).then(()=>requestAnimationFrame(()=>{
    if(location.hash===hash&&root.dataset.initialHashTarget===hash) position();
    reveal();
  }));
})()`

const contributionCueShouldReset = createIsomorphicFn()
  .server(() => requestBypassesCache(getRequest()))
  .client(() => false)

const contributionCueBootScript = (reset: boolean) =>
  `try{if(${reset}){sessionStorage.removeItem('${CONTRIBUTION_SCROLL_CUE_STORAGE_KEY}');sessionStorage.removeItem('${FONT_MORPH_CAUSE_STORAGE_KEY}')}if(sessionStorage.getItem('${CONTRIBUTION_SCROLL_CUE_STORAGE_KEY}')==='1')document.documentElement.dataset.contributionScrollCueDismissed=''}catch(e){}`

export const Route = createRootRoute({
  beforeLoad: ({ location }) => {
    if (!localeFromPath(location.pathname)) {
      throw redirect({
        href:
          pathnameForLocale(
            location.pathname.replace(
              /^\/(astar|safety|timeskip|fmri|interp|hart-mac)\/?$/,
              '/projects/$1',
            ),
            preferredLocale(),
          ) +
          location.searchStr +
          (location.hash ? `#${location.hash}` : ''),
        statusCode: 307,
        replace: true,
        headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
      })
    }
  },
  shouldReload: ({ location }) =>
    typeof document !== 'undefined' &&
    localeFromPath(location.pathname) !== document.documentElement.lang,
  loader: {
    staleReloadMode: 'blocking',
    handler: async ({ location }) => {
      // Unprefixed paths redirect before loading; explicit URL locales win.
      const locale = localeFromPath(location.pathname) ?? DEFAULT_LOCALE
      const translations = loadPageTranslations(locale)
      if (
        typeof document !== 'undefined' &&
        locale === 'ja' &&
        document.documentElement.lang !== locale
      ) {
        await Promise.allSettled([
          document.fonts.load('400 16px "Noto Sans JP"'),
          document.fonts.load('600 16px "Noto Sans JP"'),
          document.fonts.load('600 16px "Noto Serif JP"'),
        ])
      }
      return {
        locale,
        translations: await translations,
        resetContributionCue: contributionCueShouldReset(),
      }
    },
  },
  head: ({ loaderData }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
    ],
    links: [
      { rel: 'icon', type: 'image/png', sizes: '256x256', href: '/favicon.png' },
      // All three faces still start fetching from the document, preserving a
      // flicker-free warm refresh. Only the above-the-fold body face competes
      // at high priority; mono/serif and morph preparation remain eager but
      // cannot delay the LCP face or the hydration entry on a cold mobile link.
      ...[
        ['ibm-plex-sans-400-latin', 'high'],
        ['jetbrains-mono-400-latin', 'low'],
        ['source-serif-4-600-latin', 'low'],
      ].map(([font, fetchPriority]) => ({
        rel: 'preload',
        as: 'font',
        type: 'font/woff2',
        href: `/fonts/${font}.woff2`,
        crossOrigin: 'anonymous' as const,
        fetchPriority,
      })),
      ...(loaderData?.locale === 'ja'
        ? [
            ['noto-sans-jp-400-subset.woff2', 'font/woff2'],
            ['noto-sans-jp-600-subset.woff2', 'font/woff2'],
            ['noto-serif-jp-600-subset.woff2', 'font/woff2'],
          ].map(([font, type]) => ({
            rel: 'preload',
            as: 'font',
            type,
            href: `/fonts/${font}`,
            crossOrigin: 'anonymous' as const,
          }))
        : []),
      // Keep all pairs eager, but avoid a single large response. The runtime
      // reuses these preloads and parses only the pair needed for a transition.
      ...(glyphfluxPreloadsByLocale[loaderData?.locale ?? ''] ?? []).map((href) => ({
        rel: 'preload',
        as: 'fetch',
        type: 'application/json',
        href,
        crossOrigin: 'anonymous' as const,
        fetchPriority: 'low',
      })),
    ],
  }),
  notFoundComponent: NotFoundPage,
  shellComponent: RootDocument,
})

// The browser shares in-flight imports. Warming the chunk must never reserve
// the recorder or trigger recovery if the pointer is released early.
const loadRecorder = () => import('../components/RecordingRuntime')
function prepareRecorder() {
  void loadRecorder().catch(() => {})
}

function RootDocument({ children }: { children: ReactNode }) {
  useRouteFocus()
  usePageMemory()
  useHistoryFontMorph()
  // These scripts run while parsing the server document. Browsers mask the
  // nonce attribute as an empty string before React hydrates the markup.
  const router = useRouter()
  const nonce = import.meta.env.SSR ? router.options.ssr?.nonce : ''
  const pathname = useLocation({ select: (location) => location.pathname })
  const { locale, translations, resetContributionCue } = Route.useLoaderData()
  const [replay, setReplay] = useState<GTReplayerBundle | null>(null)
  const replayOpener = useRef<HTMLElement | null>(null)
  const [demo, setDemo] = useState(false)
  const [recordingFailed, setRecordingFailed] = useState(false)
  const [runtime, setRuntime] = useState<RecordingRuntimeComponent | null>(null)
  const [recorderStatus, setRecorderStatus] = useState<RecordingRuntimeStatus>('idle')
  const [recordingRequest, setRecordingRequest] = useState<RecordingRequest | null>(null)
  const nextRequestId = useRef(0)
  // Reserve synchronously. A pending avatar hold or file read can finish
  // before React has committed the other player's disabled controls.
  const busy = useRef(false)
  const status = demo ? 'demo' : replay ? 'replay' : recorderStatus
  useEffect(() => {
    if (!recordingFailed) return
    if (status !== 'idle') {
      setRecordingFailed(false)
      return
    }
    const timer = window.setTimeout(() => setRecordingFailed(false), 6000)
    return () => window.clearTimeout(timer)
  }, [recordingFailed, status])
  useLayoutEffect(() => {
    busy.current = status !== 'idle'
    // Imported replays disable the opener before the modal mounts. Restore
    // keyboard focus only after React has enabled the controls again.
    if (status === 'idle' && replayOpener.current) {
      replayOpener.current.focus({ preventScroll: true })
      replayOpener.current = null
    }
  }, [status])
  const beginDemo = useCallback(() => {
    if (busy.current) return false
    busy.current = true
    setDemo(true)
    return true
  }, [])
  const endDemo = useCallback(() => {
    busy.current = false
    setDemo(false)
  }, [])
  const openReplay = useCallback((bundle: GTReplayerBundle) => {
    if (busy.current) return
    const opener = document.activeElement
    replayOpener.current =
      opener instanceof HTMLElement && opener.closest('.identity-tools') ? opener : null
    busy.current = true
    setReplay(bundle)
  }, [])

  const startRecording = useCallback(async (locales: string[], retry = true) => {
    if (busy.current) return
    busy.current = true
    setRecorderStatus('preparing')
    const entry = history.state?.__TSR_key
    try {
      // Resolve both ends before capture. Once events exist, a deployment
      // must not force a reload to fetch the player or its dictionaries.
      const [{ RecordingRuntime }] = await Promise.all([
        loadRecorder(),
        loadReplay(),
        ...locales.map(loadTranslations),
      ])
      setRuntime(() => RecordingRuntime)
      setRecordingRequest({ id: ++nextRequestId.current, locales })
    } catch (error) {
      if (retry && (await reloadStaleRecorder(entry))) return
      busy.current = false
      setRecorderStatus('idle')
      setRecordingFailed(true)
      console.error('Unable to load the recording runtime', error)
    }
  }, [])

  useLayoutEffect(() => {
    if (consumeRecorderRetry()) {
      void startRecording([locale, ...SUPPORTED_LOCALES.filter((item) => item !== locale)], false)
    }
  }, [locale, startRecording])

  const recorderControls = useMemo<RecordingRuntimeControls>(
    () => ({
      status,
      prepare: prepareRecorder,
      start: startRecording,
      beginDemo,
      endDemo,
      openReplay,
    }),
    [status, startRecording, beginDemo, endDemo, openReplay],
  )
  const RecordingRuntime = runtime

  return (
    // suppressHydrationWarning: the theme script may set data-theme pre-hydration
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script nonce={nonce}>{TRUSTED_TYPES_BOOT_SCRIPT}</script>
        <script nonce={nonce}>
          {contributionCueBootScript(resetContributionCue) +
            DISPLAY_BOOT_SCRIPT +
            ';' +
            PAGE_ASSETS_BOOT_SCRIPT +
            ';' +
            READING_RESTORE_BOOT_SCRIPT}
        </script>
        <script nonce={nonce} type="application/ld+json">
          {JSON.stringify(pageStructuredData(locale, translations, pathname))?.replaceAll(
            '<',
            '\\u003c',
          )}
        </script>
        <HeadContent />
        {/* Start puts the nonce in meta.content. Vite reads meta.nonce for CSS hot updates. */}
        {import.meta.env.DEV && (
          <script nonce={nonce}>
            {`document.querySelector('${CSP_NONCE_META_SELECTOR}').nonce=document.currentScript.nonce`}
          </script>
        )}
      </head>
      <body suppressHydrationWarning>
        <TranslationProvider locale={locale} translations={translations}>
          <RecordingRuntimeContext.Provider value={recorderControls}>
            {/* TanStack types this slot as ReactNode and supplies its route element. */}
            {children as ReactElement}
            {recordingFailed && status === 'idle' && (
              <div className="recording-failure" role="alert">
                <Copy text={ui.recording.startFailed} />
              </div>
            )}
            {RecordingRuntime ? (
              <RecordingRuntime
                request={recordingRequest}
                onStatusChange={setRecorderStatus}
                onComplete={setReplay}
              />
            ) : null}
            {replay ? (
              <LazyReplayOverlay
                bundle={replay}
                initialLocale={locale}
                onClose={() => setReplay(null)}
              />
            ) : null}
          </RecordingRuntimeContext.Provider>
        </TranslationProvider>
        <script nonce={nonce}>{INITIAL_LAYOUT_SCRIPT}</script>
        <Scripts />
        {import.meta.env.PROD ? <Analytics /> : null}
      </body>
    </html>
  )
}
