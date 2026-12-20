import { z } from 'zod'

export const PHONE_OTP_CODE_LENGTH = 4
export const EMAIL_OTP_CODE_LENGTH = 6

export const readSchemaMessage = (error: z.ZodError): string => {
  return error.issues[0]?.message ?? '输入不正确'
}

export const parseSchema = <T>(schema: z.ZodType<T>, input: unknown): T => {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new Error(readSchemaMessage(result.error))
  }
  return result.data
}

export const PhoneNumber = z
  .string()
  .trim()
  .min(1, '请输入手机号。')
  .regex(/^1[3-9]\d{9}$/, '请输入正确的手机号。')

export type PhoneNumber = z.infer<typeof PhoneNumber>

export const Email = z
  .string()
  .trim()
  .min(1, '请输入邮箱。')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, '请输入正确的邮箱。')
  .transform((value) => value.toLowerCase())

export type Email = z.infer<typeof Email>

export const PhoneOtpCode = z
  .string()
  .trim()
  .regex(new RegExp(`^\\d{${PHONE_OTP_CODE_LENGTH}}$`), `请输入${PHONE_OTP_CODE_LENGTH}位验证码。`)

export type PhoneOtpCode = z.infer<typeof PhoneOtpCode>

export const EmailOtpCode = z
  .string()
  .trim()
  .regex(new RegExp(`^\\d{${EMAIL_OTP_CODE_LENGTH}}$`), `请输入${EMAIL_OTP_CODE_LENGTH}位验证码。`)

export type EmailOtpCode = z.infer<typeof EmailOtpCode>

export const DisplayName = z
  .string()
  .trim()
  .min(1, '请输入昵称。')
  .max(20, '昵称长度需在 1 到 20 个字符之间')

export type DisplayName = z.infer<typeof DisplayName>

export const CollectionName = z
  .string()
  .trim()
  .min(1, '请输入集合名称。')
  .max(50, '集合名称最多 50 个字符')

export type CollectionName = z.infer<typeof CollectionName>

export const CollectionColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, '颜色必须是 #RRGGBB 格式')

export type CollectionColor = z.infer<typeof CollectionColor>

export const AccessTokenName = z.string().trim().max(100, '令牌名称最多 100 个字符')

export type AccessTokenName = z.infer<typeof AccessTokenName>

export const PaginationRequestData = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(500),
  offset: z.coerce.number().int().min(0).default(0),
})

export type PaginationRequestData = z.infer<typeof PaginationRequestData>

export const apiEnvelope = <T extends z.ZodType>(data: T) => {
  return z.object({
    code: z.number(),
    message: z.string().optional(),
    data: data.optional(),
  })
}
