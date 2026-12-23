import {
  APIError,
  createAuthEndpoint,
  formCsrfMiddleware,
  sensitiveSessionMiddleware,
} from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { parseUserOutput } from 'better-auth/db'
import * as z from 'zod'

const otpEmailTypes = ['sign-in', 'email-verification', 'forget-password', 'change-email'] as const

const sendVerificationOTPBodySchema = z.object({
  email: z.string(),
  type: z.enum(otpEmailTypes),
})

const signInEmailOTPBodySchema = z
  .object({
    email: z.string(),
    otp: z.string(),
    name: z.string().optional(),
    image: z.string().optional(),
  })
  .and(z.record(z.string(), z.any()))

const requestEmailChangeBodySchema = z.object({
  newEmail: z.string(),
  otp: z.string().optional(),
})

const changeEmailBodySchema = z.object({
  newEmail: z.string(),
  otp: z.string(),
})

interface SsoEmailOtpOptions {
  sendEmailOtp: (email: string) => Promise<void>
  verifyEmailOtp: (email: string, code: string) => Promise<boolean>
}

const invalidOtpError = () => {
  return APIError.from('BAD_REQUEST', {
    code: 'INVALID_OTP',
    message: 'Invalid OTP',
  })
}

const normalizeEmail = (email: string) => {
  return email.trim().toLowerCase()
}

export const ssoEmailOTP = (options: SsoEmailOtpOptions) => {
  const sendVerificationOTP = createAuthEndpoint(
    '/email-otp/send-verification-otp',
    {
      method: 'POST',
      body: sendVerificationOTPBodySchema,
      use: [formCsrfMiddleware],
    },
    async (ctx) => {
      const email = normalizeEmail(ctx.body.email)
      if (!z.email().safeParse(email).success) {
        throw APIError.from('BAD_REQUEST', {
          code: 'INVALID_EMAIL',
          message: 'Invalid email',
        })
      }
      if (ctx.body.type === 'change-email') {
        throw APIError.from('BAD_REQUEST', {
          code: 'INVALID_TYPE',
          message: 'Invalid OTP type',
        })
      }
      await options.sendEmailOtp(email)
      return ctx.json({ success: true })
    }
  )

  const signInEmailOTP = createAuthEndpoint(
    '/sign-in/email-otp',
    {
      method: 'POST',
      body: signInEmailOTPBodySchema,
      use: [formCsrfMiddleware],
    },
    async (ctx) => {
      const email = normalizeEmail(ctx.body.email)
      const verified = await options.verifyEmailOtp(email, ctx.body.otp)
      if (!verified) {
        throw invalidOtpError()
      }

      const existing = await ctx.context.internalAdapter.findUserByEmail(email)
      let user
      if (!existing) {
        user = await ctx.context.internalAdapter.createUser(
          {
            email,
            emailVerified: true,
            name: ctx.body.name || '',
            image: ctx.body.image,
          },
          { method: 'email-otp' }
        )
      } else {
        user = existing.user
        if (!user.emailVerified) {
          user = await ctx.context.internalAdapter.updateUser(user.id, {
            emailVerified: true,
          })
        }
      }
      if (!user) {
        throw APIError.from('INTERNAL_SERVER_ERROR', {
          code: 'FAILED_TO_CREATE_USER',
          message: 'Failed to create user',
        })
      }

      const session = await ctx.context.internalAdapter.createSession(user.id)
      if (!session) {
        throw APIError.from('INTERNAL_SERVER_ERROR', {
          code: 'FAILED_TO_CREATE_SESSION',
          message: 'Failed to create session',
        })
      }
      await setSessionCookie(ctx, { session, user })
      return ctx.json({
        token: session.token,
        user: parseUserOutput(ctx.context.options, user),
      })
    }
  )

  const requestEmailChange = createAuthEndpoint(
    '/email-otp/request-email-change',
    {
      method: 'POST',
      body: requestEmailChangeBodySchema,
      use: [sensitiveSessionMiddleware],
    },
    async (ctx) => {
      const currentEmail = normalizeEmail(ctx.context.session.user.email)
      const newEmail = normalizeEmail(ctx.body.newEmail)
      if (!z.email().safeParse(newEmail).success) {
        throw APIError.from('BAD_REQUEST', {
          code: 'INVALID_EMAIL',
          message: 'Invalid email',
        })
      }
      if (newEmail === currentEmail) {
        throw APIError.from('BAD_REQUEST', {
          code: 'EMAIL_SAME',
          message: 'Email is the same',
        })
      }
      if (await ctx.context.internalAdapter.findUserByEmail(newEmail)) {
        return ctx.json({ success: true })
      }
      await options.sendEmailOtp(newEmail)
      return ctx.json({ success: true })
    }
  )

  const changeEmail = createAuthEndpoint(
    '/email-otp/change-email',
    {
      method: 'POST',
      body: changeEmailBodySchema,
      use: [sensitiveSessionMiddleware],
    },
    async (ctx) => {
      const session = ctx.context.session
      const currentEmail = normalizeEmail(session.user.email)
      const newEmail = normalizeEmail(ctx.body.newEmail)
      if (!z.email().safeParse(newEmail).success) {
        throw APIError.from('BAD_REQUEST', {
          code: 'INVALID_EMAIL',
          message: 'Invalid email',
        })
      }
      if (newEmail === currentEmail) {
        throw APIError.from('BAD_REQUEST', {
          code: 'EMAIL_SAME',
          message: 'Email is the same',
        })
      }
      const verified = await options.verifyEmailOtp(newEmail, ctx.body.otp)
      if (!verified) {
        throw invalidOtpError()
      }
      const existing = await ctx.context.internalAdapter.findUserByEmail(newEmail)
      if (existing && existing.user.id !== session.user.id) {
        throw APIError.from('BAD_REQUEST', {
          code: 'EMAIL_IN_USE',
          message: 'Email already in use',
        })
      }
      const updatedUser = await ctx.context.internalAdapter.updateUser(session.user.id, {
        email: newEmail,
        emailVerified: true,
      })
      if (!updatedUser) {
        throw APIError.from('BAD_REQUEST', {
          code: 'USER_NOT_FOUND',
          message: 'User not found',
        })
      }
      await setSessionCookie(ctx, {
        session: session.session,
        user: updatedUser,
      })
      return ctx.json({ success: true })
    }
  )

  return {
    id: 'sso-email-otp',
    version: '0.0.1',
    endpoints: {
      sendVerificationOTP,
      signInEmailOTP,
      requestEmailChange,
      changeEmail,
    },
  }
}
