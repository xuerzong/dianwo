import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAuthMethods, getEmailOtpMode } from '@/lib/auth/methods'

const clearAuthEnv = () => {
  vi.stubEnv('SMTP_HOST', '')
  vi.stubEnv('SMTP_USER', '')
  vi.stubEnv('SMTP_PASS', '')
  vi.stubEnv('THIRD_API_BASE_URL', '')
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

  it('enables email and phone OTP when THIRD_API_BASE_URL is configured', () => {
    clearAuthEnv()
    vi.stubEnv('THIRD_API_BASE_URL', 'https://sso.example.com')
    expect(getEmailOtpMode()).toBe('sso')
    expect(getAuthMethods()).toEqual({
      password: true,
      emailOtp: true,
      phoneOtp: true,
      github: false,
    })
  })

  it('enables local email OTP when SMTP is configured, independent of THIRD_API_BASE_URL', () => {
    clearAuthEnv()
    vi.stubEnv('SMTP_HOST', 'smtp.example.com')
    vi.stubEnv('SMTP_USER', 'user@example.com')
    vi.stubEnv('SMTP_PASS', 'secret')
    expect(getEmailOtpMode()).toBe('local')
    expect(getAuthMethods()).toEqual({
      password: true,
      emailOtp: true,
      phoneOtp: false,
      github: false,
    })
  })

  it('prefers local SMTP when both local SMTP and THIRD_API_BASE_URL are configured', () => {
    clearAuthEnv()
    vi.stubEnv('SMTP_HOST', 'smtp.example.com')
    vi.stubEnv('SMTP_USER', 'user@example.com')
    vi.stubEnv('SMTP_PASS', 'secret')
    vi.stubEnv('THIRD_API_BASE_URL', 'https://sso.example.com')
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
