export const CDN_BASE_URL = ''

export const getCdnUrl = (path: string): string => {
  if (/^https?:\/\//.test(path)) {
    return path
  }
  return path.startsWith('/') ? path : `/${path}`
}
