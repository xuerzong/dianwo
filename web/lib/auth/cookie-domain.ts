import { isIP } from 'node:net'

const normalizeHostname = (value: string): string | undefined => {
  const trimmed = value.trim()
  if (!trimmed) {
    return undefined
  }
  try {
    const hostname = trimmed.includes('://')
      ? new URL(trimmed).hostname
      : trimmed.replace(/^\.+/, '').replace(/\/.*$/, '').replace(/:\d+$/, '')
    const bareHostname = hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '')
    if (!bareHostname) {
      return undefined
    }
    return bareHostname
  } catch {
    return undefined
  }
}

export const resolveBetterAuthCookieDomain = (
  env: Record<string, string | undefined> = process.env
): string | undefined => {
  const configuredHostname = normalizeHostname(env.BETTER_AUTH_COOKIE_DOMAIN ?? '')
  if (configuredHostname) {
    return `.${configuredHostname}`
  }

  const rawUrl = env.BASE_URL?.trim() || env.BETTER_AUTH_URL?.trim()
  if (!rawUrl) {
    return undefined
  }

  const bareHostname = normalizeHostname(rawUrl)
  if (
    !bareHostname ||
    bareHostname === 'localhost' ||
    isIP(bareHostname) !== 0 ||
    !bareHostname.includes('.')
  ) {
    return undefined
  }
  return `.${bareHostname}`
}
