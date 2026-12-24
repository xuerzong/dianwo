import { isIP } from 'node:net'

export const resolveBetterAuthCookieDomain = (
  env: Record<string, string | undefined> = process.env
): string | undefined => {
  const configured = env.BETTER_AUTH_COOKIE_DOMAIN?.trim()
  if (configured) {
    return configured
  }

  const rawUrl = env.BASE_URL?.trim() || env.BETTER_AUTH_URL?.trim()
  if (!rawUrl) {
    return undefined
  }

  try {
    const hostname = new URL(rawUrl).hostname
    const bareHostname = hostname.replace(/^\[|\]$/g, '')
    if (
      bareHostname === 'localhost' ||
      isIP(bareHostname) !== 0 ||
      !bareHostname.includes('.')
    ) {
      return undefined
    }
    return `.${bareHostname}`
  } catch {
    return undefined
  }
}
