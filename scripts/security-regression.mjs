import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { assertBrowserPreferences } from './browser-preferences-regression.mjs'
import { analyticsContext, baseUrl, port } from './regression/browser.mjs'
import { assertAccessibleRoutes, assertKeyboardNavigation } from './regression/accessibility.mjs'
import { assertHttpPolicy } from './regression/http-policy.mjs'
import { assertBrowserPolicy, assertInlineStylesheetBlocked } from './regression/browser-policy.mjs'
import {
  assertStableSidebarGeometry,
  assertStableContributionSummaryGeometry,
} from './regression/layout.mjs'
import {
  assertCollectionNavigation,
  assertMorphCauses,
  assertStatsNavigation,
} from './regression/navigation.mjs'
import { assertRecordingReplay } from './regression/replay.mjs'

const accessibilityScans = process.argv.includes('--accessibility')
const replayOnly = process.argv.includes('--replay-only')
const preferencesOnly = process.argv.includes('--preferences-only')

function stopProcess(child) {
  if (child.exitCode === null && child.signalCode === null) child.kill()
}

async function waitForServer(child, output) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Production server exited early.\n${output.join('')}`)
    }
    try {
      const response = await fetch(`${baseUrl}/en`)
      if (response.ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Timed out waiting for ${baseUrl}.\n${output.join('')}`)
}

const serverOutput = []
const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
})
server.stdout.on('data', (chunk) => serverOutput.push(chunk.toString()))
server.stderr.on('data', (chunk) => serverOutput.push(chunk.toString()))

let browser
try {
  await waitForServer(server, serverOutput)
  await assertHttpPolicy()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  if (accessibilityScans && !replayOnly && !preferencesOnly) await assertAccessibleRoutes(browser)
  if (!replayOnly) {
    await assertBrowserPreferences(browser, { baseUrl, createContext: analyticsContext })
  }
  if (!replayOnly && !preferencesOnly) {
    await assertKeyboardNavigation(browser)
    console.log('Keyboard navigation passed (desktop/mobile, en/es/ja).')
  }
  if (!preferencesOnly) {
    await assertRecordingReplay(browser, accessibilityScans)
    console.log('Recording and replay passed.')
  }
  if (!accessibilityScans && !replayOnly && !preferencesOnly) {
    await assertBrowserPolicy(browser)
    console.log('Browser policy passed.')
    await assertStatsNavigation(browser)
    console.log('GitHub navigation freshness and server function origin checks passed.')
    await assertStableSidebarGeometry(browser)
    await assertStableContributionSummaryGeometry(browser)
    await assertInlineStylesheetBlocked(browser)
    console.log('Layout and stylesheet policy passed.')
    await assertCollectionNavigation(browser)
    console.log('Collection navigation passed.')
    await assertMorphCauses(browser)
    console.log('Morph causes passed.')
  }
  console.log('Security regression checks passed.')
} finally {
  await browser?.close()
  stopProcess(server)
  if (server.exitCode === null) {
    await Promise.race([once(server, 'exit'), new Promise((resolve) => setTimeout(resolve, 2_000))])
  }
}
