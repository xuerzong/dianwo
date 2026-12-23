import { isEmailOtpConfigured } from '@/lib/auth/email'
import { isSsoApiConfigured } from '@/lib/sso'

export interface AuthMethods {
  password: boolean
  emailOtp: boolean
  phoneOtp: boolean
  github: boolean
}

export type EmailOtpMode = 'local' | 'sso' | 'disabled'

export const getEmailOtpMode = (): EmailOtpMode => {
  if (isSsoApiConfigured()) {
    return 'sso'
  }
  if (isEmailOtpConfigured()) {
    return 'local'
  }
  return 'disabled'
}

export const getAuthMethods = (): AuthMethods => {
  const emailOtpMode = getEmailOtpMode()
  return {
    password: true,
    emailOtp: emailOtpMode !== 'disabled',
    phoneOtp: isSsoApiConfigured(),
    github: Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
    ),
  }
}
