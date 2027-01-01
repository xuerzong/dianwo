export const DEFAULT_SITE_URL = 'https://dianwo.cc'
export const DEFAULT_API_URL = 'https://api.dianwo.cc'
export const DEFAULT_APP_URL = 'https://dash.dianwo.cc'

export const DEFAULT_GITHUB_OWNER = 'xuerzong'
export const DEFAULT_GITHUB_REPO = 'dianwo'
export const DEFAULT_GITHUB_REPO_SLUG = `${DEFAULT_GITHUB_OWNER}/${DEFAULT_GITHUB_REPO}`
export const DEFAULT_GITHUB_API_URL = 'https://api.github.com'
export const DEFAULT_REPOSITORY_URL = `https://github.com/${DEFAULT_GITHUB_REPO_SLUG}`
export const DEFAULT_RELEASE_API_URL = `${DEFAULT_GITHUB_API_URL}/repos/${DEFAULT_GITHUB_REPO_SLUG}/releases/latest`
export const DEFAULT_LATEST_JSON_URL = `${DEFAULT_REPOSITORY_URL}/releases/latest/download/latest.json`
export const DEFAULT_RELEASE_CDN_URL = 'https://cdn.xuerzong.com/dianwo'

export const DEFAULT_ANALYTICS_SCRIPT_URL = 'https://cloud.umami.is/script.js'
export const DEFAULT_ANALYTICS_WEBSITE_ID = '30256d56-a513-49e0-b5ed-f5a3768fd56e'

export const LEGAL_DOC_PATHS = {
  terms: '/docs/terms',
  privacy: '/docs/privacy',
} as const

export type LegalDocKey = keyof typeof LEGAL_DOC_PATHS
