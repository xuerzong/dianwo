import { DEFAULT_SITE_URL, LEGAL_DOC_PATHS, type LegalDocKey } from '@dianwo.co/constants'

export const resolveSiteUrl = (
  configured?: string | null,
  fallback: string = DEFAULT_SITE_URL
): string => {
  const trimmed = configured?.trim()
  if (!trimmed) {
    return fallback.replace(/\/+$/, '')
  }
  return trimmed.replace(/\/+$/, '')
}

export const getLegalDocUrl = (
  configuredSiteUrl: string | null | undefined,
  doc: LegalDocKey
): string => {
  return `${resolveSiteUrl(configuredSiteUrl)}${LEGAL_DOC_PATHS[doc]}`
}
