import { z } from 'zod'
import { displayEmail } from '@/lib/utils/display'
import {
  AccessTokenName,
  DisplayName,
  Email,
  EmailOtpCode,
  PhoneNumber,
  PhoneOtpCode,
} from './common'

export const SendPhoneOtpFormData = z.object({
  phoneNumber: PhoneNumber,
})

export type SendPhoneOtpFormData = z.infer<typeof SendPhoneOtpFormData>

export const PhoneOtpFormData = SendPhoneOtpFormData.extend({
  code: PhoneOtpCode,
})

export type PhoneOtpFormData = z.infer<typeof PhoneOtpFormData>

export const SendEmailOtpFormData = z.object({
  email: Email,
})

export type SendEmailOtpFormData = z.infer<typeof SendEmailOtpFormData>

export const EmailOtpFormData = SendEmailOtpFormData.extend({
  code: EmailOtpCode,
})

export type EmailOtpFormData = z.infer<typeof EmailOtpFormData>

export const ChangeEmailFormData = EmailOtpFormData

export type ChangeEmailFormData = z.infer<typeof ChangeEmailFormData>

export const PasswordLoginFormData = z
  .object({
    account: z.string().trim(),
    password: z.string(),
  })
  .refine((value) => Boolean(value.account) && Boolean(value.password), {
    message: '请输入账号和密码。',
  })

export type PasswordLoginFormData = z.infer<typeof PasswordLoginFormData>

const PasswordValue = z
  .string()
  .min(6, '密码长度至少为 6 个字符。')
  .max(128, '密码长度不能超过 128 个字符。')

export const PasswordFormData = z
  .object({
    currentPassword: z.string().optional(),
    newPassword: PasswordValue,
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: '两次输入的密码不一致。',
    path: ['confirmPassword'],
  })

export type PasswordFormData = z.infer<typeof PasswordFormData>

export const UpdatePasswordRequestData = z.object({
  currentPassword: z.string().optional(),
  newPassword: PasswordValue,
})

export type UpdatePasswordRequestData = z.infer<typeof UpdatePasswordRequestData>

export const PasswordStatusResponseData = z.object({
  hasPassword: z.boolean(),
})

export type PasswordStatusResponseData = z.infer<typeof PasswordStatusResponseData>

export const AuthSessionResponseData = z.object({
  id: z.string(),
  current: z.boolean(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  expiresAt: z.string(),
})

export type AuthSessionResponseData = z.infer<typeof AuthSessionResponseData>

export const AuthSessionListResponseData = z.object({
  sessions: z.array(AuthSessionResponseData),
})

export type AuthSessionListResponseData = z.infer<typeof AuthSessionListResponseData>

export const ProfileFormData = z.object({
  name: DisplayName,
})

export type ProfileFormData = z.infer<typeof ProfileFormData>

export const UpdateProfileRequestData = ProfileFormData

export type UpdateProfileRequestData = z.infer<typeof UpdateProfileRequestData>

export const CreateAccessTokenFormData = z.object({
  name: AccessTokenName.optional(),
})

export type CreateAccessTokenFormData = z.infer<typeof CreateAccessTokenFormData>

export const CreateAccessTokenRequestData = CreateAccessTokenFormData

export type CreateAccessTokenRequestData = z.infer<typeof CreateAccessTokenRequestData>

export const VerifyAccessTokenRequestData = z
  .object({
    userId: z.string().trim(),
    accessToken: z.string().trim(),
  })
  .refine((value) => Boolean(value.userId) && Boolean(value.accessToken), {
    message: '缺少用户 ID 或 Access Token',
  })

export type VerifyAccessTokenRequestData = z.infer<typeof VerifyAccessTokenRequestData>

export const SendPhoneOtpRequestData = SendPhoneOtpFormData

export type SendPhoneOtpRequestData = z.infer<typeof SendPhoneOtpRequestData>

export const PhoneOtpRequestData = PhoneOtpFormData

export type PhoneOtpRequestData = z.infer<typeof PhoneOtpRequestData>

export const SendEmailOtpRequestData = SendEmailOtpFormData

export type SendEmailOtpRequestData = z.infer<typeof SendEmailOtpRequestData>

export const EmailOtpRequestData = EmailOtpFormData

export type EmailOtpRequestData = z.infer<typeof EmailOtpRequestData>

export const ChangeEmailRequestData = z.object({
  newEmail: Email,
  otp: EmailOtpCode,
})

export type ChangeEmailRequestData = z.infer<typeof ChangeEmailRequestData>

const readRecord = (value: unknown): Record<string, unknown> => {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

export const AuthUserResponseData = z.preprocess(
  (value) => {
    const record = readRecord(value)
    const rawEmail = typeof record.email === 'string' ? record.email : null
    const image = typeof record.image === 'string' ? record.image : null
    const avatar = typeof record.avatar === 'string' ? record.avatar : image
    return {
      id: typeof record.id === 'string' ? record.id : '',
      name: typeof record.name === 'string' ? record.name : '',
      email: displayEmail(rawEmail),
      phoneNumber: typeof record.phoneNumber === 'string' ? record.phoneNumber : null,
      avatar: avatar && avatar.trim() ? avatar : null,
    }
  },
  z.object({
    id: z.string(),
    name: z.string(),
    email: z.string().nullable(),
    phoneNumber: z.string().nullable(),
    avatar: z.string().nullable(),
  })
)

export type AuthUserResponseData = z.infer<typeof AuthUserResponseData>

export const PasswordSignInResponseData = z.preprocess(
  (value) => {
    const record = readRecord(value)
    return {
      token: typeof record.token === 'string' ? record.token : '',
      user: record.user,
    }
  },
  z.object({
    token: z.string(),
    user: AuthUserResponseData,
  })
)

export type PasswordSignInResponseData = z.infer<typeof PasswordSignInResponseData>

export const AccessTokenResponseData = z.preprocess(
  (value) => {
    const record = readRecord(value)
    return {
      id: typeof record.id === 'string' ? record.id : '',
      name: typeof record.name === 'string' ? record.name : '',
      token: typeof record.token === 'string' ? record.token : '',
      createdAt: typeof record.createdAt === 'string' ? record.createdAt : '',
      lastUsedAt: typeof record.lastUsedAt === 'string' ? record.lastUsedAt : null,
    }
  },
  z.object({
    id: z.string(),
    name: z.string(),
    token: z.string(),
    createdAt: z.string(),
    lastUsedAt: z.string().nullable(),
  })
)

export type AccessTokenResponseData = z.infer<typeof AccessTokenResponseData>

export const AccessTokenListResponseData = z.object({
  tokens: z.array(AccessTokenResponseData),
})

export type AccessTokenListResponseData = z.infer<typeof AccessTokenListResponseData>

export const CreateAccessTokenResponseData = z.object({
  token: AccessTokenResponseData,
})

export type CreateAccessTokenResponseData = z.infer<typeof CreateAccessTokenResponseData>

export const SessionTokenResponseData = z.object({
  token: z.string().optional(),
})

export type SessionTokenResponseData = z.infer<typeof SessionTokenResponseData>

export const AuthProvidersResponseData = z.object({
  github: z.boolean().optional(),
})

export type AuthProvidersResponseData = z.infer<typeof AuthProvidersResponseData>

export const AuthMethodsResponseData = z.object({
  password: z.boolean(),
  emailOtp: z.boolean(),
  phoneOtp: z.boolean(),
  github: z.boolean(),
})

export type AuthMethodsResponseData = z.infer<typeof AuthMethodsResponseData>
