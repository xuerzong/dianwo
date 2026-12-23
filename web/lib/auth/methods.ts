import { isEmailOtpConfigured } from '@/lib/auth/email'
import { isThirdApiConfigured } from '@/lib/third'

export interface AuthMethods {
  password: boolean
  emailOtp: boolean
  phoneOtp: boolean
  github: boolean
}

export type EmailOtpMode = 'local' | 'sso' | 'disabled'

export const getEmailOtpMode = (): EmailOtpMode => {
  if (isEmailOtpConfigured()) {
    return 'local'
  }
  if (isThirdApiConfigured()) {
    return 'sso'
  }
  return 'disabled'
}

export const getAuthMethods = (): AuthMethods => {
  const emailOtpMode = getEmailOtpMode()
  return {
    password: true,
    emailOtp: emailOtpMode !== 'disabled',
    phoneOtp: isThirdApiConfigured(),
    github: Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
    ),
  }
}
