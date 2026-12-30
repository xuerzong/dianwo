import type React from 'react'
import type { ZodType } from 'zod'
import { Button } from '../Button'
import type { ButtonProps } from '../Button'
import { Field } from '../Field'
import { Input } from '../Input'
import type { InputProps } from '../Input'
import { cx } from '../lib/cx'
import { useOtpSend } from '../lib/otp'
import s from './index.module.less'

export interface EmailOtpFormProps {
  email: string
  code: string
  targetSchema: ZodType<string>
  codeMaxLength: number
  onEmailChange: (value: string) => void
  onCodeChange: (value: string) => void
  sendCode: (email: string) => Promise<void>
  labeled?: boolean
  autoFocus?: boolean
  disabled?: boolean
  idPrefix?: string
  emailLabel?: string
  codeLabel?: string
  emailPlaceholder?: string
  codePlaceholder?: string
  sendButtonVariant?: ButtonProps['variant']
  sendButtonSize?: ButtonProps['size']
  inputSize?: InputProps['size']
  className?: string
}

export const EmailOtpForm: React.FC<EmailOtpFormProps> = ({
  email,
  code,
  targetSchema,
  codeMaxLength,
  onEmailChange,
  onCodeChange,
  sendCode,
  labeled = true,
  autoFocus = false,
  disabled = false,
  idPrefix = 'email-otp',
  emailLabel = '邮箱',
  codeLabel = '验证码',
  emailPlaceholder = '请输入邮箱',
  codePlaceholder,
  sendButtonVariant = 'secondary',
  sendButtonSize,
  inputSize = 'md',
  className,
}) => {
  const emailId = `${idPrefix}-email`
  const codeId = `${idPrefix}-code`
  const resolvedCodePlaceholder = codePlaceholder ?? `请输入${codeMaxLength}位验证码`
  const { countdown, sending, handleSendCode } = useOtpSend(targetSchema, email, sendCode, disabled)

  const emailInput = (
    <Input
      id={emailId}
      value={email}
      type="email"
      inputMode="email"
      lang="en"
      autoComplete="email"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      autoFocus={autoFocus}
      maxLength={254}
      placeholder={emailPlaceholder}
      aria-label={labeled ? undefined : emailLabel}
      disabled={disabled}
      size={inputSize}
      onChange={(event) => onEmailChange(event.target.value)}
    />
  )

  const codeInput = (
    <Input
      id={codeId}
      value={code}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={codeMaxLength}
      placeholder={resolvedCodePlaceholder}
      aria-label={labeled ? undefined : codeLabel}
      disabled={disabled}
      size={inputSize}
      onChange={(event) => onCodeChange(event.target.value)}
    />
  )

  const sendButton = (
    <Button
      type="button"
      variant={sendButtonVariant}
      size={sendButtonSize ?? inputSize}
      className={s.CodeButton}
      loading={sending}
      disabled={disabled || countdown > 0}
      onClick={() => handleSendCode()}
    >
      {countdown > 0 ? `${countdown}s` : '获取验证码'}
    </Button>
  )

  return (
    <div className={cx(s.Form, className)}>
      {labeled ? (
        <Field label={emailLabel} htmlFor={emailId}>
          {emailInput}
        </Field>
      ) : (
        emailInput
      )}
      {labeled ? (
        <Field label={codeLabel} htmlFor={codeId}>
          <div className={s.CodeRow}>
            {codeInput}
            {sendButton}
          </div>
        </Field>
      ) : (
        <div className={s.CodeRow}>
          {codeInput}
          {sendButton}
        </div>
      )}
    </div>
  )
}
