import type React from 'react'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { openUrl } from '@tauri-apps/plugin-opener'
import { getLegalDocUrl } from '@dianwo.co/utils'
import { z } from 'zod'
import {
  Button,
  EmailOtpForm,
  Field,
  Input,
  PasswordInput,
  PhoneOtpForm,
  toast,
} from '@dianwo.co/ui'
import { getRemoteWebBaseUrl, remoteAuth } from '@/api/remote'
import { useAuth } from '@/context/AuthContext'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

type LoginMode = 'otp' | 'password'
type OtpType = 'phone' | 'email'

const PHONE_PATTERN = /^1[3-9]\d{9}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const normalizeAsciiInput = (value: string): string => {
  return value.normalize('NFKC').replace(/[^\x21-\x7e]/g, '')
}

const openLegalUrl = (event: React.MouseEvent<HTMLAnchorElement>, url: string) => {
  event.preventDefault()
  openUrl(url).catch(() => {
    window.open(url, '_blank', 'noopener,noreferrer')
  })
}

export const MobileLogin: React.FC = () => {
  const t = useTranslate()
  const { loginWithToken } = useAuth()
  const [mode, setMode] = useState<LoginMode>('otp')
  const [otpType, setOtpType] = useState<OtpType>('phone')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')

  const phoneSchema = z.string().trim().regex(PHONE_PATTERN, t('account.validationPhone'))
  const emailSchema = z
    .string()
    .trim()
    .regex(EMAIL_PATTERN, t('account.validationEmail'))
    .transform((value) => value.toLowerCase())

  const completeLogin = async (token: string): Promise<void> => {
    await loginWithToken(token)
    toast.success(t('account.loginSuccess'))
  }

  const passwordMutation = useMutation({
    mutationFn: async (input: { account: string; password: string }) => {
      const token = await remoteAuth.signInWithPassword(input.account, input.password)
      await completeLogin(token)
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : t('common.unknown')
      toast.error(t('account.loginFailed', { message }))
    },
  })

  const sendPhoneMutation = useMutation({
    mutationFn: (phoneNumber: string) => remoteAuth.sendPhoneOtp(phoneNumber),
  })

  const sendEmailMutation = useMutation({
    mutationFn: (email: string) => remoteAuth.sendEmailOtp(email),
  })

  const otpLoginMutation = useMutation({
    mutationFn: async (input: { type: OtpType; target: string; code: string }) => {
      const token =
        input.type === 'phone'
          ? await remoteAuth.signInWithPhoneOtp(input.target, input.code)
          : await remoteAuth.signInWithEmailOtp(input.target, input.code)
      await completeLogin(token)
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : t('common.unknown')
      toast.error(t('account.loginFailed', { message }))
    },
  })

  const switchOtpType = (nextType: OtpType) => {
    setOtpType(nextType)
    setCode('')
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (passwordMutation.isPending || otpLoginMutation.isPending) {
      return
    }
    if (mode === 'password') {
      const nextAccount = account.trim()
      if (!nextAccount || !password) {
        toast.error(t('account.validationPassword'))
        return
      }
      passwordMutation.mutate({ account: nextAccount, password })
      return
    }
    if (otpType === 'phone') {
      const nextPhone = phoneNumber.trim()
      const nextCode = code.trim()
      if (!PHONE_PATTERN.test(nextPhone)) {
        toast.error(t('account.validationPhone'))
        return
      }
      if (!/^\d{6}$/.test(nextCode)) {
        toast.error(t('account.validationPhoneCode'))
        return
      }
      otpLoginMutation.mutate({ type: 'phone', target: nextPhone, code: nextCode })
      return
    }
    const nextEmail = email.trim().toLowerCase()
    const nextCode = code.trim()
    if (!EMAIL_PATTERN.test(nextEmail)) {
      toast.error(t('account.validationEmail'))
      return
    }
    if (!/^\d{6}$/.test(nextCode)) {
      toast.error(t('account.validationEmailCode'))
      return
    }
    otpLoginMutation.mutate({ type: 'email', target: nextEmail, code: nextCode })
  }

  const isSubmitting = passwordMutation.isPending || otpLoginMutation.isPending
  const docsBaseUrl = getRemoteWebBaseUrl()
  const termsUrl = getLegalDocUrl(docsBaseUrl, 'terms')
  const privacyUrl = getLegalDocUrl(docsBaseUrl, 'privacy')

  return (
    <div className={s.Wrap}>
      <form className={s.Form} onSubmit={handleSubmit}>
        {mode === 'otp' ? (
          <>
            <div className={s.TypeTabs} role="tablist" aria-label={t('account.otpMethod')}>
              <button
                type="button"
                role="tab"
                aria-selected={otpType === 'phone'}
                className={s.TypeTab}
                data-active={otpType === 'phone' ? 'true' : undefined}
                onClick={() => switchOtpType('phone')}
              >
                {t('account.phone')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={otpType === 'email'}
                className={s.TypeTab}
                data-active={otpType === 'email' ? 'true' : undefined}
                onClick={() => switchOtpType('email')}
              >
                {t('account.email')}
              </button>
            </div>
            {otpType === 'phone' ? (
              <PhoneOtpForm
                idPrefix="mobile-login-phone"
                phoneNumber={phoneNumber}
                code={code}
                targetSchema={phoneSchema}
                codeMaxLength={6}
                phoneLabel={t('account.phone')}
                codeLabel={t('account.code')}
                phonePlaceholder={t('account.phonePlaceholder')}
                codePlaceholder={t('account.phoneCodePlaceholder')}
                inputSize="lg"
                sendButtonSize="lg"
                disabled={otpLoginMutation.isPending}
                onPhoneNumberChange={setPhoneNumber}
                onCodeChange={setCode}
                sendCode={(nextPhoneNumber) => sendPhoneMutation.mutateAsync(nextPhoneNumber)}
              />
            ) : (
              <EmailOtpForm
                idPrefix="mobile-login-email"
                email={email}
                code={code}
                targetSchema={emailSchema}
                codeMaxLength={6}
                emailLabel={t('account.email')}
                codeLabel={t('account.code')}
                emailPlaceholder={t('account.emailPlaceholder')}
                codePlaceholder={t('account.emailCodePlaceholder')}
                inputSize="lg"
                sendButtonSize="lg"
                disabled={otpLoginMutation.isPending}
                onEmailChange={(value) => setEmail(normalizeAsciiInput(value))}
                onCodeChange={setCode}
                sendCode={(nextEmail) => sendEmailMutation.mutateAsync(nextEmail)}
              />
            )}
          </>
        ) : (
          <>
            <Field label={t('account.accountLabel')} htmlFor="mobile-login-account">
              <Input
                id="mobile-login-account"
                value={account}
                type="text"
                inputMode="email"
                size="lg"
                lang="en"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={t('account.accountPlaceholder')}
                onChange={(event) => setAccount(normalizeAsciiInput(event.target.value))}
              />
            </Field>
            <Field label={t('account.passwordLabel')} htmlFor="mobile-login-password">
              <PasswordInput
                id="mobile-login-password"
                value={password}
                size="lg"
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={t('account.passwordPlaceholder')}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
          </>
        )}
        <Button type="submit" variant="primary" size="lg" block loading={isSubmitting}>
          {isSubmitting ? t('account.loggingIn') : t('account.loginSubmit')}
        </Button>
      </form>
      <Button
        type="button"
        variant="secondary"
        size="lg"
        block
        className={s.ModeSwitch}
        disabled={isSubmitting}
        onClick={() => setMode(mode === 'otp' ? 'password' : 'otp')}
      >
        {mode === 'otp' ? t('account.switchPassword') : t('account.switchOtp')}
      </Button>
      <p className={s.Agreement}>
        {t('account.agreementPrefix')}
        <a
          href={termsUrl}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => openLegalUrl(event, termsUrl)}
        >
          {t('account.agreementTerms')}
        </a>
        {t('account.agreementAnd')}
        <a
          href={privacyUrl}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => openLegalUrl(event, privacyUrl)}
        >
          {t('account.agreementPrivacy')}
        </a>
        {t('account.agreementSuffix')}
      </p>
    </div>
  )
}
