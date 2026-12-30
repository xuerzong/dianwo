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

export interface PhoneOtpFormProps {
  phoneNumber: string
  code: string
  targetSchema: ZodType<string>
  codeMaxLength: number
  onPhoneNumberChange: (value: string) => void
  onCodeChange: (value: string) => void
  sendCode: (phoneNumber: string) => Promise<void>
  labeled?: boolean
  autoFocus?: boolean
  disabled?: boolean
  idPrefix?: string
  phoneLabel?: string
  codeLabel?: string
  phonePlaceholder?: string
  codePlaceholder?: string
  sendButtonVariant?: ButtonProps['variant']
  sendButtonSize?: ButtonProps['size']
  inputSize?: InputProps['size']
  className?: string
}

export const PhoneOtpForm: React.FC<PhoneOtpFormProps> = ({
  phoneNumber,
  code,
  targetSchema,
  codeMaxLength,
  onPhoneNumberChange,
  onCodeChange,
  sendCode,
  labeled = true,
  autoFocus = false,
  disabled = false,
  idPrefix = 'phone-otp',
  phoneLabel = '手机号',
  codeLabel = '验证码',
  phonePlaceholder = '请输入手机号',
  codePlaceholder,
  sendButtonVariant = 'secondary',
  sendButtonSize,
  inputSize = 'md',
  className,
}) => {
  const phoneId = `${idPrefix}-phone`
  const codeId = `${idPrefix}-code`
  const resolvedCodePlaceholder = codePlaceholder ?? `请输入${codeMaxLength}位验证码`
  const { countdown, sending, handleSendCode } = useOtpSend(
    targetSchema,
    phoneNumber,
    sendCode,
    disabled
  )

  const phoneInput = (
    <Input
      id={phoneId}
      value={phoneNumber}
      type="tel"
      inputMode="tel"
      lang="en"
      autoComplete="tel"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      autoFocus={autoFocus}
      maxLength={11}
      placeholder={phonePlaceholder}
      aria-label={labeled ? undefined : phoneLabel}
      disabled={disabled}
      size={inputSize}
      onChange={(event) => onPhoneNumberChange(event.target.value)}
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
        <Field label={phoneLabel} htmlFor={phoneId}>
          {phoneInput}
        </Field>
      ) : (
        phoneInput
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
