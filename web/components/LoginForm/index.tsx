'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { Button, Field, GithubIcon, Input, PasswordInput, toast } from '@dianwo/ui'
import {
  fetchAuthProviders,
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

const PHONE_REG = /^1[3-9]\d{9}$/
const EMAIL_REG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SEND_CODE_INTERVAL = 60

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
  const [countdown, setCountdown] = useState(0)
  const [desktopToken, setDesktopToken] = useState<string | null>(null)

  const providersQuery = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: fetchAuthProviders,
  })
  const githubEnabled = providersQuery.data?.github === true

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

  const sendCodeMutation = useMutation({
    mutationFn: (input: { type: OtpType; target: string }) => {
      if (input.type === 'phone') {
        return sendPhoneOtp(input.target)
      }
      return sendEmailOtp(input.target)
    },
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
    setCountdown(0)
  }

  const otpTarget = otpType === 'phone' ? phoneNumber.trim() : email.trim()
  const codeLength = otpType === 'phone' ? 4 : 6
  const targetLabel = otpType === 'phone' ? '手机号' : '邮箱'

  const validateOtpTarget = (): string | null => {
    if (!otpTarget) {
      return `请输入${targetLabel}。`
    }
    if (otpType === 'phone' && !PHONE_REG.test(otpTarget)) {
      return '请输入正确的手机号。'
    }
    if (otpType === 'email' && !EMAIL_REG.test(otpTarget)) {
      return '请输入正确的邮箱。'
    }
    return null
  }

  const handleSendCode = () => {
    if (sendCodeMutation.isPending || countdown > 0) {
      return
    }
    const validationError = validateOtpTarget()
    if (validationError) {
      toast.error(validationError)
      return
    }
    sendCodeMutation.mutate(
      { type: otpType, target: otpTarget },
      {
        onSuccess: () => {
          setCountdown(SEND_CODE_INTERVAL)
          toast.success('验证码已发送，请注意查收')
        },
        onError: (nextError) => {
          toast.error(
            nextError instanceof Error ? nextError.message : '验证码发送失败，请稍后重试。'
          )
        },
      }
    )
  }

  const handlePasswordSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (passwordMutation.isPending) {
      return
    }
    const trimmedAccount = account.trim()
    if (!trimmedAccount || !password) {
      toast.error('请输入账号和密码。')
      return
    }
    passwordMutation.mutate(
      { account: trimmedAccount, password },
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
    const validationError = validateOtpTarget()
    if (validationError) {
      toast.error(validationError)
      return
    }
    const trimmedCode = code.trim()
    const codeReg = new RegExp(`^\\d{${codeLength}}$`)
    if (!codeReg.test(trimmedCode)) {
      toast.error(`请输入${codeLength}位验证码。`)
      return
    }
    otpLoginMutation.mutate(
      { type: otpType, target: otpTarget, code: trimmedCode },
      {
        onSuccess: handleLoginSuccess,
        onError: (nextError) => {
          toast.error(nextError instanceof Error ? nextError.message : '登录失败，请稍后重试。')
        },
      }
    )
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (mode === 'otp') {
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

  if (desktopToken) {
    return renderCard(
      <>
        <div className={styles.BrandRow}>
          <img className={styles.Logo} src="/logo.svg" alt="" />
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
        <img className={styles.Logo} src="/logo.svg" alt="" />
        <span>Dianwo 英语</span>
      </div>
      {variant !== 'dialog' && (
        <>
          <h1 className={styles.Title}>登录 Dianwo 英语</h1>
          <p className={styles.Description}>
            {mode === 'otp'
              ? '使用邮箱或手机号验证码登录，学习数据将同步到云端。'
              : '使用邮箱或手机号和密码登录，学习数据将同步到云端。'}
          </p>
        </>
      )}
      {desktop && <p className={styles.DesktopHint}>登录完成后会自动返回桌面客户端。</p>}

      <form className={styles.Form} onSubmit={(event) => handleSubmit(event)}>
        {mode === 'otp' ? (
          <>
            <div className={styles.TypeTabs} role="tablist" aria-label="验证码方式">
              <button
                type="button"
                role="tab"
                aria-selected={otpType === 'phone'}
                className={styles.TypeTab}
                data-active={otpType === 'phone' ? 'true' : undefined}
                onClick={() => switchOtpType('phone')}
              >
                手机号
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={otpType === 'email'}
                className={styles.TypeTab}
                data-active={otpType === 'email' ? 'true' : undefined}
                onClick={() => switchOtpType('email')}
              >
                邮箱
              </button>
            </div>
            <Field label={targetLabel} htmlFor="login-otp-target">
              <Input
                id="login-otp-target"
                value={otpType === 'phone' ? phoneNumber : email}
                type={otpType === 'email' ? 'email' : 'tel'}
                inputMode={otpType === 'phone' ? 'tel' : 'email'}
                autoComplete={otpType === 'phone' ? 'tel' : 'email'}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={otpType === 'phone' ? 11 : 254}
                placeholder={otpType === 'phone' ? '请输入手机号' : '请输入邮箱'}
                onChange={(event) => {
                  if (otpType === 'phone') {
                    setPhoneNumber(event.target.value)
                  } else {
                    setEmail(event.target.value)
                  }
                }}
              />
            </Field>
            <Field label="验证码" htmlFor="login-otp-code">
              <div className={styles.CodeRow}>
                <Input
                  id="login-otp-code"
                  value={code}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={codeLength}
                  placeholder={`请输入${codeLength}位验证码`}
                  onChange={(event) => setCode(event.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className={styles.CodeButton}
                  loading={sendCodeMutation.isPending}
                  disabled={countdown > 0}
                  onClick={() => handleSendCode()}
                >
                  {countdown > 0 ? `${countdown}s` : '获取验证码'}
                </Button>
              </div>
            </Field>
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
        disabled={!githubEnabled}
        title={githubEnabled ? undefined : '请先配置 GITHUB_CLIENT_ID 和 GITHUB_CLIENT_SECRET'}
        onClick={() => handleGithubLogin()}
      >
        <GithubIcon className={styles.GithubIcon} />
        使用 GitHub 登录
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="lg"
        block
        className={styles.ModeSwitch}
        onClick={() => switchMode(mode === 'otp' ? 'password' : 'otp')}
      >
        {mode === 'otp' ? '使用密码登录' : '使用验证码登录'}
      </Button>
    </>
  )
}
