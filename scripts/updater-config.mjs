import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fallback = join(homedir(), '.tauri', 'dianwo.key.pub')
const pubkey =
  process.env.TAURI_SIGNING_PUBLIC_KEY?.trim() ||
  (existsSync(fallback) ? readFileSync(fallback, 'utf8').trim() : '')

if (!pubkey) {
  console.error(
    'Missing TAURI_SIGNING_PUBLIC_KEY (or ~/.tauri/dianwo.key.pub). ' +
      'Set the updater public key before building a release.'
  )
  process.exit(1)
}

const output = join(root, 'desktop', 'tauri.updater.conf.json')
writeFileSync(
  output,
  `${JSON.stringify({ plugins: { updater: { pubkey } } }, null, 2)}\n`
)
console.log(`Wrote ${output}`)
