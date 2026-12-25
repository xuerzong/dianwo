import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAuthMethods, getEmailOtpMode } from '@/lib/auth/methods'

const clearAuthEnv = () => {
  vi.stubEnv('SSO_API_BASE_URL', '')
  vi.stubEnv('SSO_API_TOKEN', '')
  vi.stubEnv('SUPER_TOKEN', '')
  vi.stubEnv('GITHUB_CLIENT_ID', '')
  vi.stubEnv('GITHUB_CLIENT_SECRET', '')
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('auth methods', () => {
  it('only enables password login when nothing is configured', () => {
    clearAuthEnv()
    expect(getEmailOtpMode()).toBe('disabled')
    expect(getAuthMethods()).toEqual({
      password: true,
      emailOtp: false,
      phoneOtp: false,
      github: false,
    })
  })

  it('does not enable phone OTP without SUPER_TOKEN', () => {
    clearAuthEnv()
    vi.stubEnv('SSO_API_BASE_URL', 'https://sso.example.com')
    expect(getEmailOtpMode()).toBe('disabled')
    expect(getAuthMethods()).toEqual({
      password: true,
      emailOtp: false,
      phoneOtp: false,
      github: false,
    })
  })

  it('enables email and phone OTP when SSO_API_BASE_URL and SUPER_TOKEN are configured', () => {
    clearAuthEnv()
    vi.stubEnv('SSO_API_BASE_URL', 'https://oss.example.com')
    vi.stubEnv('SUPER_TOKEN', 'super-token')
    vi.stubEnv('GITHUB_CLIENT_ID', 'github-client')
    vi.stubEnv('GITHUB_CLIENT_SECRET', 'github-secret')
    expect(getEmailOtpMode()).toBe('local')
    expect(getAuthMethods()).toEqual({
      password: true,
      emailOtp: true,
      phoneOtp: true,
      github: true,
    })
  })
})
