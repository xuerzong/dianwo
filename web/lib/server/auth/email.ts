import nodemailer from 'nodemailer'

type OtpEmailType = 'sign-in' | 'email-verification' | 'forget-password' | 'change-email'

interface SmtpConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  from: string
}

const getSmtpConfig = (): SmtpConfig | null => {
  const host = process.env.SMTP_HOST?.trim()
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS
  if (!host || !user || !pass) {
    return null
  }
  const port = Number(process.env.SMTP_PORT || 465)
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465
  return {
    host,
    port,
    secure,
    user,
    pass,
    from: process.env.SMTP_FROM?.trim() || user,
  }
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

const buildOtpEmailHtml = (code: string): string => {
  return [
    '<div style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', sans-serif; padding: 24px; color: #1f2937;">',
    '<h2 style="margin: 0 0 16px; font-size: 20px;">Dianwo 英语验证码</h2>',
    `<p style="margin: 0 0 12px;">你的验证码是 <strong style="font-size: 24px; letter-spacing: 4px;">${code}</strong></p>`,
    '<p style="margin: 0; color: #6b7280;">5 分钟内有效。如非本人操作，请忽略此邮件。</p>',
    '</div>',
  ].join('')
}

export const sendOtpEmail = async (
  email: string,
  code: string,
  type: OtpEmailType
): Promise<void> => {
  const config = getSmtpConfig()
  if (!config) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('邮件服务未配置')
    }
    console.log(`[email-otp] ${email} -> ${code}`)
    return
  }

  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  })

  await transport.sendMail({
    from: config.from,
    to: email,
    subject: getSubject(type),
    text: `你的验证码是 ${code}，5 分钟内有效。如非本人操作，请忽略此邮件。`,
    html: buildOtpEmailHtml(code),
  })
}
