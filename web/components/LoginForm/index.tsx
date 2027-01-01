'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { getLegalDocUrl } from '@dianwo.co/utils'
import {
  BrandLogo,
  Button,
  EmailOtpForm,
  Field,
  GithubIcon,
  Input,
  PasswordInput,
  PhoneOtpForm,
  Spinner,
  toast,
  UserAvatar,
} from '@dianwo.co/ui'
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
  fetchCurrentUser,
  fetchSessionToken,
  sendEmailOtp,
  sendPhoneOtp,
  signInWithEmailOtp,
  signInWithGithub,
  signInWithPassword,
  signInWithPhoneOtp,
  type PasswordSignInResult,
} from '@/services/auth'
import { formatDisplayUserName } from '@/lib/utils/display'
import styles from './index.module.less'

type LoginMode = 'otp' | 'password'
type OtpType = 'phone' | 'email'
type AccountSelectType = 'current' | 'other'

interface LoginFormProps {
  desktop?: boolean
  variant?: 'page' | 'dialog'
  onSuccess?: () => void
}

const TERMS_URL = getLegalDocUrl(process.env.NEXT_PUBLIC_BASE_URL, 'terms')
const PRIVACY_URL = getLegalDocUrl(process.env.NEXT_PUBLIC_BASE_URL, 'privacy')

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
  const [accountSelectType, setAccountSelectType] = useState<AccountSelectType | null>(null)

  const methodsQuery = useQuery({
    queryKey: ['auth', 'methods'],
    queryFn: fetchAuthMethods,
  })
  const currentUserQuery = useQuery({
    queryKey: ['auth', 'current-user'],
    queryFn: fetchCurrentUser,
    retry: false,
  })
  const currentUser = currentUserQuery.data ?? null
  const activeAccountSelectType: AccountSelectType =
    currentUser && (accountSelectType ?? 'current') === 'current' ? 'current' : 'other'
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

  const currentAccountMutation = useMutation({
    mutationFn: async () => {
      if (!desktop) {
        return null
      }
      const token = await fetchSessionToken()
      if (!token) {
        throw new Error('未获取到登录凭证，请重试。')
      }
      return token
    },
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

  const handleUseCurrentAccount = () => {
    if (!currentUser || currentAccountMutation.isPending) {
      return
    }
    if (!desktop) {
      if (onSuccess) {
        onSuccess()
        return
      }
      window.location.href = '/'
      return
    }
    currentAccountMutation.mutate(undefined, {
      onSuccess: (token) => {
        if (token) {
          setDesktopToken(token)
        }
      },
      onError: (nextError) => {
        toast.error(nextError instanceof Error ? nextError.message : '登录失败，请稍后重试。')
      },
    })
  }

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
  const isCurrentAccountView = activeAccountSelectType === 'current' && Boolean(currentUser)
  const currentAccountName = currentUser
    ? formatDisplayUserName(currentUser.name, currentUser.id)
    : ''
  const currentAccountContact = currentUser
    ? currentUser.email || currentUser.phoneNumber || ''
    : ''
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

  if (methodsQuery.isPending || currentUserQuery.isPending) {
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
          <BrandLogo className={styles.BrandLogo} />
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

  const renderLoginMethods = () => {
    return (
      <>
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
                  inputSize="lg"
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
                  inputSize="lg"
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
                  size="lg"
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
                  size="lg"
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

  return renderCard(
    <>
      <div className={styles.BrandRow}>
        <BrandLogo className={styles.BrandLogo} />
      </div>

      {isCurrentAccountView && currentUser ? (
        <div className={styles.CurrentAccount}>
          <div className={styles.CurrentAccountInfo}>
            <UserAvatar
              seed={currentUser.id}
              src={currentUser.avatar}
              alt={currentAccountName}
              className={styles.CurrentAccountAvatar}
            />
            <div className={styles.CurrentAccountText}>
              <span className={styles.CurrentAccountName}>{currentAccountName}</span>
              {currentAccountContact && (
                <span className={styles.CurrentAccountContact}>{currentAccountContact}</span>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="lg"
            block
            loading={currentAccountMutation.isPending}
            onClick={() => handleUseCurrentAccount()}
          >
            {currentAccountMutation.isPending ? '登录中…' : '使用当前账号登录'}
          </Button>
        </div>
      ) : (
        renderLoginMethods()
      )}

      {currentUser && (
        <Button
          type="button"
          variant="ghost"
          size="lg"
          block
          className={styles.AccountSwitch}
          onClick={() => {
            setAccountSelectType(activeAccountSelectType === 'current' ? 'other' : 'current')
          }}
        >
          {isCurrentAccountView ? '切换其他账号登录' : '使用当前账号登录'}
        </Button>
      )}

      <p className={styles.Agreement}>
        注册登录即代表已阅读并同意我们的
        <a href={TERMS_URL} target="_blank" rel="noreferrer">
          服务条款
        </a>
        和
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
          隐私服务
        </a>
        。
      </p>
    </>
  )
}
