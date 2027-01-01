import { resolveSiteUrl } from '@dianwo.co/utils'
import { renderOtpEmail } from '@dianwo.co/email'
import { getSsoApiBaseUrl, isSsoApiConfigured } from '@/lib/sso'

type OtpEmailType = 'sign-in' | 'email-verification' | 'forget-password' | 'change-email'

interface EmailApiConfig {
  baseUrl: string
  token: string
}

const getEmailApiConfig = (): EmailApiConfig | null => {
  const token = process.env.SUPER_TOKEN?.trim() || ''
  if (!isSsoApiConfigured() || !token) {
    return null
  }
  return {
    baseUrl: getSsoApiBaseUrl(),
    token,
  }
}

const getEmailLogoUrl = (): string => {
  const baseUrl = resolveSiteUrl(
    process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.NEXT_PUBLIC_BASE_URL
  )
  return `${baseUrl}/logo.png`
}

const getSubject = (type: OtpEmailType): string => {
  if (type === 'change-email') {
    return 'Dianwo 英语邮箱变更验证码'
  }
  if (type === 'forget-password') {
    return 'Dianwo 英语重置密码验证码'
  }
  return 'Dianwo 英语登录验证码'
}

export const isEmailOtpConfigured = (): boolean => {
  return getEmailApiConfig() !== null
}

export const sendOtpEmail = async (
  email: string,
  code: string,
  type: OtpEmailType
): Promise<void> => {
  const config = getEmailApiConfig()
  if (!config) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('邮件服务未配置')
    }
    console.log(`[email-otp] ${email} -> ${code}`)
    return
  }

  const html = await renderOtpEmail(code, { logoUrl: getEmailLogoUrl() })
  let response: Response
  try {
    response = await fetch(`${config.baseUrl}/api/v0/email/send`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'x-super-token': config.token,
      },
      body: JSON.stringify({
        to: [email],
        subject: getSubject(type),
        text: `你的验证码是 ${code}，5 分钟内有效。如非本人操作，请忽略此邮件。`,
        html,
      }),
      cache: 'no-store',
    })
  } catch {
    throw new Error('无法连接邮件服务，请稍后重试。')
  }

  let payload: { code?: unknown; message?: unknown } | null = null
  try {
    payload = (await response.json()) as { code?: unknown; message?: unknown }
  } catch {
    payload = null
  }

  if (!response.ok) {
    const message =
      typeof payload?.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : '邮件发送失败，请稍后重试。'
    throw new Error(message)
  }
  if (payload && typeof payload.code === 'number' && payload.code !== 0) {
    const message =
      typeof payload.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : '邮件发送失败，请稍后重试。'
    throw new Error(message)
  }
}
