const configuredCdnBaseUrl = process.env.NEXT_PUBLIC_CDN_BASE_URL?.trim()

export const resolveCdnBaseUrl = (value: string | undefined): string => {
  const trimmed = value?.trim()
  if (!trimmed || trimmed === '/') {
    return ''
  }
  return trimmed.replace(/\/+$/, '')
}

export const CDN_BASE_URL = resolveCdnBaseUrl(configuredCdnBaseUrl)

export const cdnUrl = (path: string): string => {
  const normalizedPath = path.replace(/^\/+/, '')
  if (!CDN_BASE_URL) {
    return `/${normalizedPath}`
  }
  return `${CDN_BASE_URL}/${normalizedPath}`
}
