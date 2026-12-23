import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { ZodType } from 'zod'

export const OTP_SEND_INTERVAL = 60

export const readOtpErrorMessage = (error: unknown, fallback: string): string => {
  return error instanceof Error ? error.message : fallback
}

export const useOtpSend = (
  targetSchema: ZodType<string>,
  target: string,
  sendCode: (value: string) => Promise<void>,
  disabled: boolean
) => {
  const [countdown, setCountdown] = useState(0)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (countdown <= 0) {
      return
    }
    const timer = window.setTimeout(() => {
      setCountdown((current) => Math.max(0, current - 1))
    }, 1000)
    return () => {
      window.clearTimeout(timer)
    }
  }, [countdown])

  const handleSendCode = async () => {
    if (disabled || sending || countdown > 0) {
      return
    }
    const parsed = targetSchema.safeParse(target)
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? '输入不正确')
      return
    }
    setSending(true)
    try {
      await sendCode(parsed.data)
      setCountdown(OTP_SEND_INTERVAL)
      toast.success('验证码已发送，请注意查收')
    } catch (nextError) {
      toast.error(readOtpErrorMessage(nextError, '验证码发送失败，请稍后重试。'))
    } finally {
      setSending(false)
    }
  }

  return {
    countdown,
    sending,
    handleSendCode,
  }
}
