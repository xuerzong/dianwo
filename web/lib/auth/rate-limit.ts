import { NextResponse, type NextRequest } from 'next/server'
import { getRateLimitMessage, rateLimit } from '@/lib/cache/rate-limit'
import type { RateLimitResult } from '@/lib/cache/rate-limit'
import { readJsonRecord, readStringField } from '@/lib/http'
import { getClientIp } from '@/lib/ip'

type AuthScope = 'better-auth' | 'local'

interface RateLimitRule {
  identifier: string
  limit: number
  window?: number
}

const readAuthPath = (pathname: string): string => {
  for (const prefix of ['/api/v1/auth/', '/api/auth/']) {
    const index = pathname.indexOf(prefix)
    if (index >= 0) {
      return pathname.slice(index + prefix.length).replace(/^\/+|\/+$/g, '')
    }
  }
  return pathname.replace(/^\/+|\/+$/g, '')
}

const readScope = (pathname: string): AuthScope => {
  return pathname.includes('/api/v1/auth/') ? 'local' : 'better-auth'
}

const buildRulesForScope = (
  scope: AuthScope,
  path: string,
  method: string,
  ip: string
): RateLimitRule[] => {
  const rules: RateLimitRule[] = []
  if (scope === 'local') {
    const root = path.split('/')[0] ?? ''
    if (root === 'logout' && method === 'POST') {
      rules.push({ identifier: `logout:${ip}`, limit: 10 })
    } else if (root === 'profile' && method === 'PATCH') {
      rules.push({ identifier: `update-profile:${ip}`, limit: 5 })
    } else if (root === 'password' && method === 'PATCH') {
      rules.push({ identifier: `update-password:${ip}`, limit: 5 })
    } else if (root === 'sessions' && (method === 'POST' || method === 'DELETE')) {
      rules.push({ identifier: `manage-sessions:${ip}`, limit: 10 })
    } else if (root === 'tokens' && method === 'POST') {
      rules.push({ identifier: `create-access-token:${ip}`, limit: 10 })
    } else if (root === 'tokens' && method === 'DELETE') {
      rules.push({ identifier: `delete-access-token:${ip}`, limit: 10 })
    } else if (root === 'access-token' && method === 'POST') {
      rules.push({ identifier: `create-access-token:${ip}`, limit: 10 })
    } else if (root === 'verify-access-token' && method === 'POST') {
      rules.push({ identifier: `verify-access-token:${ip}`, limit: 10 })
    }
  }

  if (scope === 'better-auth') {
    switch (path) {
      case 'sign-in/email':
      case 'sign-in/phone-number':
        rules.push({ identifier: `signin-password:${ip}`, limit: 10 })
        break
      case 'sign-in/email-otp':
        rules.push({ identifier: `signin:${ip}`, limit: 5 })
        break
      case 'phone-number/verify':
        rules.push({ identifier: `signin:${ip}`, limit: 5 })
        break
      case 'email-otp/send-verification-otp':
        rules.push({ identifier: `send-email-otp:${ip}`, limit: 5 })
        break
      case 'phone-number/send-otp':
        rules.push({ identifier: `send-phone-otp:${ip}`, limit: 5 })
        break
      case 'email-otp/request-email-change':
        rules.push({ identifier: `send-email-otp:${ip}`, limit: 5 })
        break
      case 'email-otp/change-email':
        rules.push({ identifier: `change-email:${ip}`, limit: 5 })
        break
      case 'sign-up/email':
        rules.push({ identifier: `sign-up:${ip}`, limit: 5 })
        break
      case 'change-password':
        rules.push({ identifier: `change-password:${ip}`, limit: 5 })
        break
      default:
        break
    }
  }

  if (rules.length === 0) {
    const root = path.split('/')[0] || 'root'
    rules.push({
      identifier: `auth:${scope}:${method}:${root}:${ip}`,
      limit: 60,
    })
  }
  return rules
}

const appendTargetRules = (
  rules: RateLimitRule[],
  scope: AuthScope,
  path: string,
  body: Record<string, unknown>
) => {
  if (scope !== 'better-auth') {
    return
  }
  switch (path) {
    case 'email-otp/send-verification-otp':
    case 'email-otp/request-email-change': {
      const email = readStringField(
        body,
        path === 'email-otp/request-email-change' ? 'newEmail' : 'email'
      ).toLowerCase()
      if (email) {
        rules.push({ identifier: `send-email-otp:email:${email}`, limit: 1 })
      }
      break
    }
    case 'phone-number/send-otp': {
      const phoneNumber = readStringField(body, 'phoneNumber')
      if (phoneNumber) {
        rules.push({ identifier: `send-phone-otp:phone:${phoneNumber}`, limit: 1 })
      }
      break
    }
    case 'phone-number/verify': {
      const phoneNumber = readStringField(body, 'phoneNumber')
      if (phoneNumber) {
        rules.push({ identifier: `signin:phone:${phoneNumber}`, limit: 10 })
      }
      break
    }
    default:
      break
  }
}

const applyRateLimitRules = async (rules: RateLimitRule[]): Promise<RateLimitResult | null> => {
  for (const rule of rules) {
    const result = await rateLimit(rule.identifier, rule.limit, rule.window)
    if (!result.success) {
      return result
    }
  }
  return null
}

export const enforceAuthRateLimit = async (request: NextRequest): Promise<NextResponse | null> => {
  const path = readAuthPath(request.nextUrl.pathname)
  const scope = readScope(request.nextUrl.pathname)
  const method = request.method.toUpperCase()
  const ip = getClientIp(request)
  const rules = buildRulesForScope(scope, path, method, ip)
  const body = method === 'GET' || method === 'HEAD' ? {} : await readJsonRecord(request.clone())
  appendTargetRules(rules, scope, path, body)

  const limited = await applyRateLimitRules(rules)
  if (!limited) {
    return null
  }
  const retryAfter =
    limited.reset > 0 ? Math.max(1, limited.reset - Math.floor(Date.now() / 1000)) : 60
  return NextResponse.json(
    { code: 'TOO_MANY_REQUESTS', message: getRateLimitMessage(limited.reset) },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  )
}
