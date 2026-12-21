import { readResponseErrorMessage } from '@/lib/client-http'

const DEFAULT_API_BASE_URL = 'http://localhost:9899'

export const getThirdApiBaseUrl = (): string => {
  const configured = process.env.THIRD_API_BASE_URL?.trim()
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  return DEFAULT_API_BASE_URL
}

export const sendThirdPhoneOtp = async (phoneNumber: string): Promise<void> => {
  let response: Response
  try {
    response = await fetch(`${getThirdApiBaseUrl()}/api/v1/auth/send-phone-otp`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ phoneNumber }),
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
    response = await fetch(`${getThirdApiBaseUrl()}/api/v1/auth/verify-phone-otp`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ phoneNumber, code }),
      cache: 'no-store',
    })
  } catch {
    return false
  }
  if (!response.ok) {
    return false
  }
  try {
    const data = (await response.json()) as { success?: unknown }
    return data.success === true
  } catch {
    return false
  }
}
