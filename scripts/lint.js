import { spawn } from 'node:child_process'

// Keep the build:check prefix in package.json so release verification can reuse it.
// Let both checks finish (including browser teardown) even when one fails.
for (const command of [
  'node scripts/check-email-identities.mjs && node scripts/check-japanese-font-coverage.mjs && oxlint --quiet . && oxfmt --check .',
  'node scripts/lint-design.js',
]) {
  const child = spawn(command, { shell: true, stdio: 'inherit', windowsHide: true })
  child.on('close', (code) => {
    if (code !== 0) process.exitCode = 1
  })
}
