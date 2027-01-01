import { DEFAULT_APP_URL, DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'
import { resolveSiteUrl } from '@dianwo.co/utils'

export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_BASE_URL)
export const repositoryUrl = DEFAULT_REPOSITORY_URL
export const docsUrl = '/docs'

export const APP_URL = resolveSiteUrl(
  process.env.NEXT_PUBLIC_APP_URL,
  process.env.NODE_ENV === 'development' ? 'http://localhost:9898' : DEFAULT_APP_URL
)
