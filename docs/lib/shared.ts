import { DEFAULT_GITHUB_OWNER, DEFAULT_GITHUB_REPO } from '@dianwo.co/constants'
import { createGetUrl } from 'fumadocs-core/source'

export const appName = 'Dianwo 英语'
export const docsRoute = '/docs'
export const docsImageRoute = '/og/docs'

export const gitConfig = {
  user: DEFAULT_GITHUB_OWNER,
  repo: DEFAULT_GITHUB_REPO,
  branch: 'main',
}

const getImageUrl = createGetUrl(docsImageRoute)

export const getPageImageUrl = (page: { slugs: string[]; locale?: string }) => {
  const segments = [...page.slugs, 'image.png']

  return { segments, url: getImageUrl(segments, page.locale) }
}
