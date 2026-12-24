import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { bearer, emailOTP, phoneNumber } from 'better-auth/plugins'
import db from '@/lib/db'
import * as dbSchema from '@/lib/db/schema'
import { sendOtpEmail } from '@/lib/auth/email'
import { resolveBetterAuthCookieDomain } from '@/lib/auth/cookie-domain'
import { getEmailOtpMode } from '@/lib/auth/methods'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import { PhoneNumber } from '@/lib/schemas'
import { isSsoApiConfigured, sendSsoPhoneOtp, verifySsoPhoneOtp } from '@/lib/sso'

const baseURL = process.env.BETTER_AUTH_URL?.trim().replace(/\/+$/, '') || 'http://localhost:9898'

const mobileTrustedOrigins = [
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'http://localhost:1420',
]
const configuredTrustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
const trustedOrigins = Array.from(new Set([...mobileTrustedOrigins, ...configuredTrustedOrigins]))

const githubClientId = process.env.GITHUB_CLIENT_ID?.trim() ?? ''
const githubClientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() ?? ''
const emailOtpMode = getEmailOtpMode()
const phoneOtpEnabled = isSsoApiConfigured()
const cookieDomain = resolveBetterAuthCookieDomain()

export const auth = betterAuth({
  baseURL,
  secret:
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    'dianwo-english-dev-secret-change-me',
  trustedOrigins,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: dbSchema.users,
      session: dbSchema.sessions,
      account: dbSchema.accounts,
      verification: dbSchema.verifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    maxPasswordLength: 128,
    password: {
      hash: hashPassword,
      verify: async ({ hash, password }) => verifyPassword(password, hash),
    },
  },
  socialProviders: {
    github: {
      clientId: githubClientId,
      clientSecret: githubClientSecret,
    },
  },
  ...(cookieDomain
    ? {
        advanced: {
          crossSubDomainCookies: {
            enabled: true,
            domain: cookieDomain,
          },
        },
      }
    : {}),
  plugins: [
    bearer(),
    ...(emailOtpMode === 'local'
      ? [
          emailOTP({
            sendVerificationOTP: async ({ email, otp, type }) => {
              await sendOtpEmail(email, otp, type)
            },
            otpLength: 6,
            expiresIn: 5 * 60,
            changeEmail: {
              enabled: true,
              verifyCurrentEmail: false,
            },
          }),
        ]
      : []),
    phoneNumber({
      otpLength: 6,
      sendOTP: async ({ phoneNumber: targetPhoneNumber }) => {
        if (!phoneOtpEnabled) {
          throw new Error('PHONE_OTP_NOT_CONFIGURED')
        }
        await sendSsoPhoneOtp(targetPhoneNumber)
      },
      verifyOTP: async ({ phoneNumber: targetPhoneNumber, code }) => {
        if (!phoneOtpEnabled) {
          return false
        }
        return verifySsoPhoneOtp(targetPhoneNumber, code)
      },
      phoneNumberValidator: (phoneNumber) => PhoneNumber.safeParse(phoneNumber).success,
      signUpOnVerification: {
        getTempEmail: (phoneNumber) => `${phoneNumber}@phone.local`,
        getTempName: (phoneNumber) => `用户${phoneNumber.slice(-4)}`,
      },
    }),
  ],
})
