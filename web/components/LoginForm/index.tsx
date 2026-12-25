'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import {
  Button,
  EmailOtpForm,
  Field,
  GithubIcon,
  Input,
  PasswordInput,
  PhoneOtpForm,
  Spinner,
  toast,
} from '@dianwo.co/ui'
import { cdnUrl } from '@/lib/cdn'
import {
  EMAIL_OTP_CODE_LENGTH,
  Email,
  EmailOtpFormData,
  PHONE_OTP_CODE_LENGTH,
  PasswordLoginFormData,
  PhoneNumber,
  PhoneOtpFormData,
  readSchemaMessage,
} from '@/lib/schemas'
import {
  fetchAuthMethods,
  fetchSessionToken,
  sendEmailOtp,
  sendPhoneOtp,
  signInWithEmailOtp,
  signInWithGithub,
  signInWithPassword,
  signInWithPhoneOtp,
  type PasswordSignInResult,
} from '@/services/auth'
import styles from './index.module.less'

type LoginMode = 'otp' | 'password'
type OtpType = 'phone' | 'email'

interface LoginFormProps {
  desktop?: boolean
  variant?: 'page' | 'dialog'
  onSuccess?: () => void
}

const getDesktopProtocolUrl = (token: string): string => {
  return `dianwo://auth?token=${encodeURIComponent(token)}`
}

export const LoginForm: React.FC<LoginFormProps> = ({
  desktop = false,
  variant = 'page',
  onSuccess,
}) => {
  const [mode, setMode] = useState<LoginMode>('otp')
  const [otpType, setOtpType] = useState<OtpType>('phone')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [desktopToken, setDesktopToken] = useState<string | null>(null)

  const methodsQuery = useQuery({
    queryKey: ['auth', 'methods'],
    queryFn: fetchAuthMethods,
  })
  const methods = methodsQuery.data ?? {
    password: true,
    emailOtp: false,
    phoneOtp: false,
    github: false,
  }
  const passwordEnabled = methods.password
  const emailOtpEnabled = methods.emailOtp
  const phoneOtpEnabled = methods.phoneOtp
  const otpEnabled = emailOtpEnabled || phoneOtpEnabled
  const githubEnabled = methods.github
  const resolveActiveMode = (): LoginMode => {
    if (mode === 'otp' && !otpEnabled) {
      return passwordEnabled ? 'password' : mode
    }
    if (mode === 'password' && !passwordEnabled && otpEnabled) {
      return 'otp'
    }
    return mode
  }
  const activeMode = resolveActiveMode()
  const resolveActiveOtpType = (): OtpType => {
    if (otpType === 'phone' && phoneOtpEnabled) {
      return 'phone'
    }
    if (otpType === 'email' && emailOtpEnabled) {
      return 'email'
    }
    if (phoneOtpEnabled) {
      return 'phone'
    }
    return 'email'
  }
  const activeOtpType = resolveActiveOtpType()
  const resolveLoginDescription = (): string => {
    if (activeMode !== 'otp') {
      return '使用邮箱或手机号和密码登录，学习数据将同步到云端。'
    }
    if (emailOtpEnabled && phoneOtpEnabled) {
      return '使用邮箱或手机号验证码登录，学习数据将同步到云端。'
    }
    if (emailOtpEnabled) {
      return '使用邮箱验证码登录，学习数据将同步到云端。'
    }
    return '使用手机号验证码登录，学习数据将同步到云端。'
  }
  const loginDescription = resolveLoginDescription()

  const sessionTokenQuery = useQuery({
    queryKey: ['auth', 'session-token'],
    queryFn: fetchSessionToken,
    enabled: desktop,
  })

  const passwordMutation = useMutation({
    mutationFn: (input: { account: string; password: string }) => {
      return signInWithPassword(input.account, input.password)
    },
  })

  const sendPhoneMutation = useMutation({
    mutationFn: sendPhoneOtp,
  })

  const sendEmailMutation = useMutation({
    mutationFn: sendEmailOtp,
  })

  const otpLoginMutation = useMutation({
    mutationFn: (input: { type: OtpType; target: string; code: string }) => {
      if (input.type === 'phone') {
        return signInWithPhoneOtp(input.target, input.code)
      }
      return signInWithEmailOtp(input.target, input.code)
    },
  })

  const githubMutation = useMutation({
    mutationFn: () => signInWithGithub(desktop ? '/login?desktop=1' : '/'),
    onError: (nextError) => {
      toast.error(nextError instanceof Error ? nextError.message : 'GitHub 登录失败，请稍后重试。')
    },
  })

  useEffect(() => {
    if (sessionTokenQuery.data) {
      setDesktopToken(sessionTokenQuery.data)
    }
  }, [sessionTokenQuery.data])

  useEffect(() => {
    if (!desktopToken) {
      return
    }
    const timer = window.setTimeout(() => {
      window.location.href = getDesktopProtocolUrl(desktopToken)
    }, 600)
    return () => {
      window.clearTimeout(timer)
    }
  }, [desktopToken])

  const handleGithubLogin = () => {
    if (githubMutation.isPending) {
      return
    }
    githubMutation.mutate()
  }

  const handleLoginSuccess = (data: PasswordSignInResult) => {
    if (desktop) {
      if (!data.token) {
        toast.error('未获取到登录凭证，请重试。')
        return
      }
      setDesktopToken(data.token)
      return
    }
    if (onSuccess) {
      onSuccess()
      return
    }
    window.location.href = '/'
  }

  const switchMode = (nextMode: LoginMode) => {
    setMode(nextMode)
  }

  const switchOtpType = (nextType: OtpType) => {
    setOtpType(nextType)
    setCode('')
  }

  const handlePasswordSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (passwordMutation.isPending) {
      return
    }
    const parsed = PasswordLoginFormData.safeParse({ account, password })
    if (!parsed.success) {
      toast.error(readSchemaMessage(parsed.error))
      return
    }
    passwordMutation.mutate(
      { account: parsed.data.account, password: parsed.data.password },
      {
        onSuccess: handleLoginSuccess,
        onError: (nextError) => {
          toast.error(nextError instanceof Error ? nextError.message : '登录失败，请稍后重试。')
        },
      }
    )
  }

  const handleOtpSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (otpLoginMutation.isPending) {
      return
    }
    if (activeOtpType === 'phone') {
      const parsed = PhoneOtpFormData.safeParse({ phoneNumber, code })
      if (!parsed.success) {
        toast.error(readSchemaMessage(parsed.error))
        return
      }
      otpLoginMutation.mutate(
        { type: 'phone', target: parsed.data.phoneNumber, code: parsed.data.code },
        {
          onSuccess: handleLoginSuccess,
          onError: (nextError) => {
            toast.error(nextError instanceof Error ? nextError.message : '登录失败，请稍后重试。')
          },
        }
      )
      return
    }
    const parsed = EmailOtpFormData.safeParse({ email, code })
    if (!parsed.success) {
      toast.error(readSchemaMessage(parsed.error))
      return
    }
    otpLoginMutation.mutate(
      { type: 'email', target: parsed.data.email, code: parsed.data.code },
      {
        onSuccess: handleLoginSuccess,
        onError: (nextError) => {
          toast.error(nextError instanceof Error ? nextError.message : '登录失败，请稍后重试。')
        },
      }
    )
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (activeMode === 'otp') {
      handleOtpSubmit(event)
      return
    }
    handlePasswordSubmit(event)
  }

  const isSubmitting = passwordMutation.isPending || otpLoginMutation.isPending
  const cardClassName = variant === 'dialog' ? `${styles.Card} ${styles.DialogCard}` : styles.Card

  const renderCard = (children: React.ReactNode) => {
    if (variant === 'dialog') {
      return <div className={cardClassName}>{children}</div>
    }
    return (
      <div className={styles.Page}>
        <div className={styles.Card}>{children}</div>
      </div>
    )
  }

  if (methodsQuery.isPending) {
    return renderCard(
      <div className={styles.Loading}>
        <Spinner className={styles.LoadingSpinner} />
      </div>
    )
  }

  if (desktopToken) {
    return renderCard(
      <>
        <div className={styles.BrandRow}>
          <img className={styles.Logo} src={cdnUrl('/logo.svg')} alt="" />
          <span>Dianwo 英语</span>
        </div>
        <div className={styles.Success}>
          <CheckCircle2 className={styles.SuccessIcon} />
          <h1>登录成功</h1>
          <p>登录完成后会自动返回桌面客户端。</p>
          <Button
            type="button"
            variant="primary"
            size="lg"
            block
            onClick={() => {
              window.location.href = getDesktopProtocolUrl(desktopToken)
            }}
          >
            打开桌面客户端
          </Button>
        </div>
      </>
    )
  }

  return renderCard(
    <>
      {variant !== 'dialog' && (
        <div className={styles.TopRow}>
          <Link href="/" className={styles.BackLink}>
            <ArrowLeft className={styles.BackIcon} />
            返回首页
          </Link>
        </div>
      )}
      <div className={styles.BrandRow}>
        <img className={styles.Logo} src={cdnUrl('/logo.svg')} alt="" />
        <span>Dianwo 英语</span>
      </div>
      {variant !== 'dialog' && (
        <>
          <h1 className={styles.Title}>登录 Dianwo 英语</h1>
          <p className={styles.Description}>{loginDescription}</p>
        </>
      )}
      {desktop && <p className={styles.DesktopHint}>登录完成后会自动返回桌面客户端。</p>}

      <form className={styles.Form} onSubmit={(event) => handleSubmit(event)}>
        {activeMode === 'otp' ? (
          <>
            {emailOtpEnabled && phoneOtpEnabled && (
              <div className={styles.TypeTabs} role="tablist" aria-label="验证码方式">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeOtpType === 'phone'}
                  className={styles.TypeTab}
                  data-active={activeOtpType === 'phone' ? 'true' : undefined}
                  onClick={() => switchOtpType('phone')}
                >
                  手机号
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeOtpType === 'email'}
                  className={styles.TypeTab}
                  data-active={activeOtpType === 'email' ? 'true' : undefined}
                  onClick={() => switchOtpType('email')}
                >
                  邮箱
                </button>
              </div>
            )}
            {activeOtpType === 'phone' ? (
              <PhoneOtpForm
                idPrefix="login-phone"
                phoneNumber={phoneNumber}
                code={code}
                targetSchema={PhoneNumber}
                codeMaxLength={PHONE_OTP_CODE_LENGTH}
                disabled={otpLoginMutation.isPending}
                onPhoneNumberChange={setPhoneNumber}
                onCodeChange={setCode}
                sendCode={(nextPhoneNumber) => sendPhoneMutation.mutateAsync(nextPhoneNumber)}
              />
            ) : (
              <EmailOtpForm
                idPrefix="login-email"
                email={email}
                code={code}
                targetSchema={Email}
                codeMaxLength={EMAIL_OTP_CODE_LENGTH}
                disabled={otpLoginMutation.isPending}
                onEmailChange={setEmail}
                onCodeChange={setCode}
                sendCode={(nextEmail) => sendEmailMutation.mutateAsync(nextEmail)}
              />
            )}
          </>
        ) : (
          <>
            <Field label="邮箱或手机号" htmlFor="login-account">
              <Input
                id="login-account"
                value={account}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="邮箱或手机号"
                onChange={(event) => setAccount(event.target.value)}
              />
            </Field>
            <Field label="密码" htmlFor="login-password">
              <PasswordInput
                id="login-password"
                value={password}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="输入密码"
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
          </>
        )}
        <Button type="submit" variant="primary" size="lg" block loading={isSubmitting}>
          {isSubmitting ? '登录中…' : '登录'}
        </Button>
      </form>

      {githubEnabled && (
        <>
          <div className={styles.Divider}>
            <span>或</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            block
            className={styles.GithubButton}
            loading={githubMutation.isPending}
            onClick={() => handleGithubLogin()}
          >
            <GithubIcon className={styles.GithubIcon} />
            使用 GitHub 登录
          </Button>
        </>
      )}
      {passwordEnabled && otpEnabled && (
        <Button
          type="button"
          variant="secondary"
          size="lg"
          block
          className={styles.ModeSwitch}
          onClick={() => switchMode(activeMode === 'otp' ? 'password' : 'otp')}
        >
          {activeMode === 'otp' ? '使用密码登录' : '使用验证码登录'}
        </Button>
      )}
    </>
  )
}
