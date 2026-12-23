import { readResponseErrorMessage } from '@/lib/client-http'

const DEFAULT_API_BASE_URL = 'http://localhost:3080'

export const getThirdApiBaseUrl = (): string => {
  const configured = process.env.THIRD_API_BASE_URL?.trim()
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  return DEFAULT_API_BASE_URL
}

export const isThirdApiConfigured = (): boolean => {
  return Boolean(process.env.THIRD_API_BASE_URL?.trim())
}

const getThirdApiSecret = (): string => {
  return (process.env.OSS_API_SECRET || '').trim()
}

const getThirdApiHeaders = (): Record<string, string> => {
  const secret = getThirdApiSecret()
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(secret ? { 'x-api-secret': secret } : {}),
  }
}

const readSsoSuccess = async (response: Response): Promise<boolean> => {
  if (!response.ok) {
    return false
  }
  try {
    const data = (await response.json()) as { code?: unknown; success?: unknown }
    return data.code === 0 || data.success === true
  } catch {
    return false
  }
}

export const sendThirdPhoneOtp = async (phoneNumber: string): Promise<void> => {
  let response: Response
  try {
    response = await fetch(`${getThirdApiBaseUrl()}/api/v0/auth/phone-otp/send`, {
      method: 'POST',
      headers: getThirdApiHeaders(),
      body: JSON.stringify({ phone_number: phoneNumber }),
      cache: 'no-store',
    })
  } catch {
    throw new Error('无法连接短信服务，请稍后重试。')
  }
  if (!response.ok) {
    throw new Error(await readResponseErrorMessage(response, '验证码发送失败，请稍后重试。'))
  }
}

export const verifyThirdPhoneOtp = async (phoneNumber: string, code: string): Promise<boolean> => {
  let response: Response
  try {
    response = await fetch(`${getThirdApiBaseUrl()}/api/v0/auth/phone-otp/check`, {
      method: 'POST',
      headers: getThirdApiHeaders(),
      body: JSON.stringify({ phone_number: phoneNumber, otp: code }),
      cache: 'no-store',
    })
  } catch {
    return false
  }
  return readSsoSuccess(response)
}

export const sendThirdEmailOtp = async (email: string): Promise<void> => {
  let response: Response
  try {
    response = await fetch(`${getThirdApiBaseUrl()}/api/v0/auth/email-otp/send`, {
      method: 'POST',
      headers: getThirdApiHeaders(),
      body: JSON.stringify({ email }),
      cache: 'no-store',
    })
  } catch {
    throw new Error('无法连接邮件服务，请稍后重试。')
  }
  if (!response.ok) {
    throw new Error(await readResponseErrorMessage(response, '验证码发送失败，请稍后重试。'))
  }
}

export const verifyThirdEmailOtp = async (email: string, code: string): Promise<boolean> => {
  let response: Response
  try {
    response = await fetch(`${getThirdApiBaseUrl()}/api/v0/auth/email-otp/check`, {
      method: 'POST',
      headers: getThirdApiHeaders(),
      body: JSON.stringify({ email, otp: code }),
      cache: 'no-store',
    })
  } catch {
    return false
  }
  return readSsoSuccess(response)
}
