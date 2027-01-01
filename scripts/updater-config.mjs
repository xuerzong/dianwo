import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_LATEST_JSON_URL,
  DEFAULT_RELEASE_CDN_URL,
  DEFAULT_SITE_URL,
} from '../packages/constants/src/site.ts'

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

const tag = process.env.RELEASE_TAG?.trim().replace(/^refs\/tags\//, '')
const rawVersion = tag?.replace(/^v/, '')
const dateVersionMatch = rawVersion ? /^(\d{4})\.(\d{1,2})\.(\d{1,2})$/.exec(rawVersion) : null
if (
  rawVersion &&
  (!dateVersionMatch ||
    Number(dateVersionMatch[2]) < 1 ||
    Number(dateVersionMatch[2]) > 12 ||
    Number(dateVersionMatch[3]) < 1 ||
    Number(dateVersionMatch[3]) > 31)
) {
  console.error(`RELEASE_TAG must be a date version like v2026.12.08 or v2027.1.1, got: ${tag}`)
  process.exit(1)
}
const version = dateVersionMatch
  ? `${Number(dateVersionMatch[1])}.${Number(dateVersionMatch[2])}.${Number(dateVersionMatch[3])}`
  : undefined

const configuredSiteUrl = process.env.NEXT_PUBLIC_BASE_URL?.trim()
const siteUrl = (configuredSiteUrl || DEFAULT_SITE_URL).replace(/\/+$/, '')
const configuredEndpoints = process.env.TAURI_UPDATER_ENDPOINTS?.split(',')
  .map((value) => value.trim())
  .filter(Boolean)
const endpoints =
  configuredEndpoints && configuredEndpoints.length > 0
    ? configuredEndpoints
    : [
        `${siteUrl}/latest.json`,
        ...(configuredSiteUrl
          ? []
          : [`${DEFAULT_RELEASE_CDN_URL}/latest.json`, DEFAULT_LATEST_JSON_URL]),
      ]

const output = join(root, 'desktop', 'tauri.updater.conf.json')
writeFileSync(
  output,
  `${JSON.stringify(
    {
      ...(version ? { version } : {}),
      plugins: { updater: { pubkey, endpoints } },
    },
    null,
    2
  )}\n`
)
console.log(`Wrote ${output}${version ? ` (version ${version})` : ''}`)
