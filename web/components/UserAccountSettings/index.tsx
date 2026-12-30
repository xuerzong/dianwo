'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useRouter } from 'nextjs-toploader/app'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, LogOut, MonitorSmartphone, Trash2 } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmailOtpForm,
  Input,
  PasswordInput,
  PhoneOtpForm,
  toast,
  UserAvatar,
} from '@dianwo.co/ui'
import {
  EMAIL_OTP_CODE_LENGTH,
  Email,
  EmailOtpFormData,
  PHONE_OTP_CODE_LENGTH,
  PasswordFormData,
  PhoneNumber,
  PhoneOtpFormData,
  ProfileFormData,
  readSchemaMessage,
} from '@/lib/schemas'
import {
  bindPhone,
  changeEmail,
  fetchAuthMethods,
  fetchAuthSessions,
  fetchPasswordStatus,
  revokeAllAuthSessions,
  revokeAuthSession,
  revokeOtherAuthSessions,
  sendChangeEmailOtp,
  sendPhoneOtp,
  signOut,
  updatePassword,
  updateProfile,
  type AuthSession,
  type AuthUser,
} from '@/services/auth'
import { formatDateTimeMinute } from '@/lib/utils/display'
import styles from './index.module.less'

const detectBrowser = (userAgent: string): string | null => {
  if (/Edg\//i.test(userAgent)) {
    return 'Edge'
  }
  if (/Chrome\//i.test(userAgent)) {
    return 'Chrome'
  }
  if (/Firefox\//i.test(userAgent)) {
    return 'Firefox'
  }
  if (/Safari\//i.test(userAgent)) {
    return 'Safari'
  }
  return null
}

const detectOs = (userAgent: string): string | null => {
  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return 'iOS'
  }
  if (/Android/i.test(userAgent)) {
    return 'Android'
  }
  if (/Mac OS X/i.test(userAgent)) {
    return 'macOS'
  }
  if (/Windows/i.test(userAgent)) {
    return 'Windows'
  }
  if (/Linux/i.test(userAgent)) {
    return 'Linux'
  }
  return null
}

const formatSessionDevice = (userAgent: string | null): string => {
  if (!userAgent) {
    return '未知设备'
  }
  const browser = detectBrowser(userAgent)
  const os = detectOs(userAgent)
  const label = [browser, os].filter(Boolean).join(' · ')
  return label || userAgent.slice(0, 60)
}

const describeSession = (session: AuthSession): string => {
  return formatSessionDevice(session.userAgent)
}

const formatSessionIp = (ipAddress: string | null): string | null => {
  if (!ipAddress) {
    return null
  }
  const normalized = ipAddress.trim().toLowerCase()
  if (!normalized) {
    return null
  }
  if (
    /^0+(?::0+)*$/.test(normalized) ||
    normalized === '::' ||
    normalized === '::1' ||
    normalized === '0:0:0:0:0:0:0:1' ||
    normalized === '127.0.0.1'
  ) {
    return '本地'
  }
  return ipAddress
}

const readErrorMessage = (error: unknown, fallback: string): string => {
  return error instanceof Error ? error.message : fallback
}

interface UserAccountSettingsProps {
  user: AuthUser
  onUserChange: (user: AuthUser) => void
}

export const UserAccountSettings: React.FC<UserAccountSettingsProps> = ({ user, onUserChange }) => {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [name, setName] = useState(user.name)

  const [phoneNumber, setPhoneNumber] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [phoneOpen, setPhoneOpen] = useState(false)

  const [email, setEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [emailOpen, setEmailOpen] = useState(false)

  const [passwordOpen, setPasswordOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [revokeAllOpen, setRevokeAllOpen] = useState(false)

  const methodsQuery = useQuery({
    queryKey: ['auth', 'methods'],
    queryFn: fetchAuthMethods,
  })
  const passwordStatusQuery = useQuery({
    queryKey: ['auth', 'password-status'],
    queryFn: fetchPasswordStatus,
  })
  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: fetchAuthSessions,
  })
  const phoneOtpEnabled = methodsQuery.data?.phoneOtp === true
  const emailOtpEnabled = methodsQuery.data?.emailOtp === true
  const hasPassword = passwordStatusQuery.data === true
  const sessions = sessionsQuery.data ?? []
  const otherSessions = sessions.filter((item) => {
    return !item.current
  })

  useEffect(() => {
    setName(user.name)
  }, [user])

  const invalidateCurrentUser = () => {
    queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
  }

  const profileMutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: (updated) => {
      onUserChange(updated)
      toast.success('保存成功')
      invalidateCurrentUser()
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '保存失败，请稍后重试。'))
    },
  })

  const sendPhoneMutation = useMutation({
    mutationFn: sendPhoneOtp,
  })

  const bindPhoneMutation = useMutation({
    mutationFn: (input: { phoneNumber: string; code: string }) => {
      return bindPhone(input.phoneNumber, input.code)
    },
    onSuccess: (updated) => {
      onUserChange(updated)
      setPhoneOpen(false)
      setPhoneNumber('')
      setPhoneCode('')
      toast.success('手机号已更新')
      invalidateCurrentUser()
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '更换手机号失败。'))
    },
  })

  const sendEmailMutation = useMutation({
    mutationFn: sendChangeEmailOtp,
  })

  const bindEmailMutation = useMutation({
    mutationFn: (input: { email: string; code: string }) => {
      return changeEmail(input.email, input.code)
    },
    onSuccess: (updated) => {
      onUserChange(updated)
      setEmailOpen(false)
      setEmail('')
      setEmailCode('')
      toast.success('邮箱已更新')
      invalidateCurrentUser()
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '更换邮箱失败。'))
    },
  })

  const passwordMutation = useMutation({
    mutationFn: updatePassword,
    onSuccess: () => {
      toast.success(hasPassword ? '密码已更新' : '密码已设置')
      setPasswordOpen(false)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      queryClient.invalidateQueries({ queryKey: ['auth', 'password-status'] })
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '保存密码失败，请稍后重试。'))
    },
  })

  const revokeSessionMutation = useMutation({
    mutationFn: revokeAuthSession,
    onSuccess: (currentRevoked) => {
      toast.success('会话已撤销')
      if (currentRevoked) {
        queryClient.clear()
        router.push('/login')
        router.refresh()
        return
      }
      queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] })
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '撤销会话失败，请稍后重试。'))
    },
  })

  const revokeOtherSessionsMutation = useMutation({
    mutationFn: revokeOtherAuthSessions,
    onSuccess: () => {
      toast.success('已退出其他设备')
      queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] })
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '退出其他设备失败，请稍后重试。'))
    },
  })

  const revokeAllSessionsMutation = useMutation({
    mutationFn: revokeAllAuthSessions,
    onSuccess: () => {
      setRevokeAllOpen(false)
      toast.success('已退出所有设备')
      queryClient.clear()
      router.push('/login')
      router.refresh()
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '退出所有设备失败，请稍后重试。'))
    },
  })

  const logoutMutation = useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      toast.success('已退出登录')
      queryClient.clear()
      router.push('/')
      router.refresh()
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '退出登录失败，请稍后重试。'))
    },
  })

  const handleProfileSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (profileMutation.isPending) {
      return
    }
    const parsed = ProfileFormData.safeParse({ name })
    if (!parsed.success) {
      toast.error(readSchemaMessage(parsed.error))
      return
    }
    profileMutation.mutate({ name: parsed.data.name })
  }

  const handlePhoneOpenChange = (nextOpen: boolean) => {
    if (bindPhoneMutation.isPending) {
      return
    }
    setPhoneOpen(nextOpen)
    if (!nextOpen) {
      setPhoneNumber('')
      setPhoneCode('')
    }
  }

  const handleEmailOpenChange = (nextOpen: boolean) => {
    if (bindEmailMutation.isPending) {
      return
    }
    setEmailOpen(nextOpen)
    if (!nextOpen) {
      setEmail('')
      setEmailCode('')
    }
  }

  const handlePasswordOpenChange = (nextOpen: boolean) => {
    if (passwordMutation.isPending) {
      return
    }
    setPasswordOpen(nextOpen)
    if (!nextOpen) {
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    }
  }

  const handlePasswordSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (passwordMutation.isPending) {
      return
    }
    const parsed = PasswordFormData.safeParse({
      currentPassword: hasPassword ? currentPassword : undefined,
      newPassword,
      confirmPassword,
    })
    if (!parsed.success) {
      toast.error(readSchemaMessage(parsed.error))
      return
    }
    passwordMutation.mutate(parsed.data)
  }

  const handleBindPhone = () => {
    if (bindPhoneMutation.isPending) {
      return
    }
    const parsed = PhoneOtpFormData.safeParse({ phoneNumber, code: phoneCode })
    if (!parsed.success) {
      toast.error(readSchemaMessage(parsed.error))
      return
    }
    bindPhoneMutation.mutate({
      phoneNumber: parsed.data.phoneNumber,
      code: parsed.data.code,
    })
  }

  const handleBindEmail = () => {
    if (bindEmailMutation.isPending) {
      return
    }
    const parsed = EmailOtpFormData.safeParse({ email, code: emailCode })
    if (!parsed.success) {
      toast.error(readSchemaMessage(parsed.error))
      return
    }
    bindEmailMutation.mutate({ email: parsed.data.email, code: parsed.data.code })
  }

  return (
    <div className={styles.Panel}>
      <section className={styles.Card} aria-label="基本信息">
        <div className={styles.CardHead}>
          <h2 className={styles.CardTitle}>基本信息</h2>
          <p className={styles.CardDescription}>修改昵称。</p>
        </div>
        <form className={styles.ProfileForm} onSubmit={handleProfileSubmit}>
          <div className={styles.Avatar}>
            <UserAvatar seed={user.id} src={user.avatar} alt={user.name} />
          </div>
          <div className={styles.Fields}>
            <div className={styles.Field}>
              <label className={styles.Label} htmlFor="settings-name">
                昵称
              </label>
              <Input
                id="settings-name"
                value={name}
                maxLength={20}
                placeholder="请输入昵称"
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className={styles.Actions}>
              <Button type="submit" variant="primary" loading={profileMutation.isPending}>
                保存修改
              </Button>
            </div>
          </div>
        </form>
      </section>

      <section className={styles.Card} aria-label="登录密码">
        <div className={styles.CardHeadRow}>
          <div className={styles.CardHead}>
            <h2 className={styles.CardTitle}>登录密码</h2>
            <p className={styles.CardDescription}>
              {hasPassword
                ? '已设置密码，可用于账号密码登录。'
                : '尚未设置密码，设置后可使用密码登录。'}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className={styles.CardAction}
            disabled={passwordStatusQuery.isPending}
            onClick={() => {
              setPasswordOpen(true)
            }}
          >
            <KeyRound className={styles.CardIcon} />
            {hasPassword ? '更改密码' : '设置密码'}
          </Button>
        </div>
      </section>

      {phoneOtpEnabled && (
        <section className={styles.Card} aria-label="手机号">
          <div className={styles.CardHeadRow}>
            <div className={styles.CardHead}>
              <h2 className={styles.CardTitle}>手机号</h2>
              <p className={styles.CardDescription}>当前绑定：{user.phoneNumber || '未绑定'}</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={styles.CardAction}
              onClick={() => {
                setPhoneNumber('')
                setPhoneCode('')
                setPhoneOpen(true)
              }}
            >
              {user.phoneNumber ? '更换手机号' : '绑定手机号'}
            </Button>
          </div>
        </section>
      )}

      {emailOtpEnabled && (
        <section className={styles.Card} aria-label="邮箱">
          <div className={styles.CardHeadRow}>
            <div className={styles.CardHead}>
              <h2 className={styles.CardTitle}>邮箱</h2>
              <p className={styles.CardDescription}>当前绑定：{user.email || '未绑定'}</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={styles.CardAction}
              onClick={() => {
                setEmail('')
                setEmailCode('')
                setEmailOpen(true)
              }}
            >
              {user.email ? '更换邮箱' : '绑定邮箱'}
            </Button>
          </div>
        </section>
      )}

      <section className={styles.Card} aria-label="登录会话">
        <div className={styles.CardHeadRow}>
          <div className={styles.CardHead}>
            <h2 className={styles.CardTitle}>登录会话</h2>
            <p className={styles.CardDescription}>查看当前账号的登录设备，并管理其他会话。</p>
          </div>
          <div className={styles.SessionHeadActions}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={otherSessions.length === 0 || revokeOtherSessionsMutation.isPending}
              loading={revokeOtherSessionsMutation.isPending}
              onClick={() => revokeOtherSessionsMutation.mutate()}
            >
              退出其他设备
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={revokeAllSessionsMutation.isPending}
              onClick={() => setRevokeAllOpen(true)}
            >
              退出全部设备
            </Button>
          </div>
        </div>

        {sessionsQuery.isPending && <p className={styles.SessionState}>正在加载会话…</p>}

        {sessionsQuery.isError && (
          <p className={styles.SessionState}>
            加载会话失败。
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                sessionsQuery.refetch()
              }}
            >
              重试
            </Button>
          </p>
        )}

        {!sessionsQuery.isPending && !sessionsQuery.isError && sessions.length === 0 && (
          <p className={styles.SessionState}>暂无登录会话。</p>
        )}

        {sessions.length > 0 && (
          <div className={styles.SessionList}>
            {sessions.map((session) => {
              const revoking =
                revokeSessionMutation.isPending && revokeSessionMutation.variables === session.id
              const ipLabel = formatSessionIp(session.ipAddress)
              return (
                <div key={session.id} className={styles.SessionRow}>
                  <span className={styles.SessionIcon}>
                    <MonitorSmartphone />
                  </span>
                  <div className={styles.SessionInfo}>
                    <span className={styles.SessionTitleRow}>
                      <strong className={styles.SessionDevice}>{describeSession(session)}</strong>
                      {session.current && <span className={styles.CurrentBadge}>当前设备</span>}
                    </span>
                    <span className={styles.SessionMeta}>
                      {ipLabel ? `${ipLabel} · ` : ''}
                      最近活动 {formatDateTimeMinute(session.updatedAt)}
                    </span>
                  </div>
                  {!session.current && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className={styles.SessionAction}
                      loading={revoking}
                      onClick={() => revokeSessionMutation.mutate(session.id)}
                    >
                      <Trash2 className={styles.RowActionIcon} />
                      撤销
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className={styles.Card} aria-label="退出登录">
        <div className={styles.CardHeadRow}>
          <div className={styles.CardHead}>
            <h2 className={styles.CardTitle}>退出登录</h2>
            <p className={styles.CardDescription}>退出当前账号，返回本地模式。</p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            className={`${styles.CardAction} ${styles.LogoutButton}`}
            loading={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
          >
            <LogOut className={styles.LogoutIcon} />
            退出登录
          </Button>
        </div>
      </section>

      <Dialog open={passwordOpen} onOpenChange={handlePasswordOpenChange}>
        <DialogContent size="sm">
          <DialogHeader>
            <div>
              <DialogTitle>{hasPassword ? '更改密码' : '设置密码'}</DialogTitle>
              <DialogDescription>
                {hasPassword
                  ? '输入当前密码并设置新密码。'
                  : '设置后可使用邮箱或手机号和密码登录。'}
              </DialogDescription>
            </div>
            <DialogClose aria-label="关闭" disabled={passwordMutation.isPending} />
          </DialogHeader>
          <form onSubmit={handlePasswordSubmit}>
            <div className={styles.DialogBody}>
              {hasPassword && (
                <div className={styles.Field}>
                  <label className={styles.Label} htmlFor="settings-current-password">
                    当前密码
                  </label>
                  <PasswordInput
                    id="settings-current-password"
                    value={currentPassword}
                    autoComplete="current-password"
                    placeholder="请输入当前密码"
                    onChange={(event) => setCurrentPassword(event.target.value)}
                  />
                </div>
              )}
              <div className={styles.Field}>
                <label className={styles.Label} htmlFor="settings-new-password">
                  新密码
                </label>
                <PasswordInput
                  id="settings-new-password"
                  value={newPassword}
                  autoComplete="new-password"
                  placeholder="至少 6 位字符"
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </div>
              <div className={styles.Field}>
                <label className={styles.Label} htmlFor="settings-confirm-password">
                  确认新密码
                </label>
                <PasswordInput
                  id="settings-confirm-password"
                  value={confirmPassword}
                  autoComplete="new-password"
                  placeholder="再次输入新密码"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={passwordMutation.isPending}
                onClick={() => handlePasswordOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={passwordMutation.isPending}
                disabled={!newPassword || !confirmPassword || (hasPassword && !currentPassword)}
              >
                {hasPassword ? '保存密码' : '设置密码'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={revokeAllOpen} onOpenChange={setRevokeAllOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <div>
              <DialogTitle>退出全部设备</DialogTitle>
              <DialogDescription>确定退出当前账号的所有登录设备吗？</DialogDescription>
            </div>
            <DialogClose aria-label="关闭" disabled={revokeAllSessionsMutation.isPending} />
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={revokeAllSessionsMutation.isPending}
              onClick={() => setRevokeAllOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={revokeAllSessionsMutation.isPending}
              onClick={() => revokeAllSessionsMutation.mutate()}
            >
              退出全部设备
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {phoneOtpEnabled && (
        <Dialog open={phoneOpen} onOpenChange={handlePhoneOpenChange}>
          <DialogContent size="sm">
            <DialogHeader>
              <div>
                <DialogTitle>{user.phoneNumber ? '更换手机号' : '绑定手机号'}</DialogTitle>
                <DialogDescription>验证新手机号后完成绑定。</DialogDescription>
              </div>
              <DialogClose aria-label="关闭" disabled={bindPhoneMutation.isPending} />
            </DialogHeader>
            <div className={styles.DialogBody}>
              <PhoneOtpForm
                idPrefix="settings-phone"
                labeled={false}
                autoFocus
                phoneNumber={phoneNumber}
                code={phoneCode}
                targetSchema={PhoneNumber}
                codeMaxLength={PHONE_OTP_CODE_LENGTH}
                disabled={bindPhoneMutation.isPending}
                phoneLabel="新手机号"
                codeLabel="手机验证码"
                phonePlaceholder="新手机号"
                codePlaceholder={`${PHONE_OTP_CODE_LENGTH}位验证码`}
                sendButtonVariant="primary"
                onPhoneNumberChange={setPhoneNumber}
                onCodeChange={setPhoneCode}
                sendCode={(nextPhoneNumber) => sendPhoneMutation.mutateAsync(nextPhoneNumber)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={bindPhoneMutation.isPending}
                onClick={() => handlePhoneOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={bindPhoneMutation.isPending}
                disabled={!phoneNumber.trim() || !phoneCode.trim()}
                onClick={() => handleBindPhone()}
              >
                确定
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {emailOtpEnabled && (
        <Dialog open={emailOpen} onOpenChange={handleEmailOpenChange}>
          <DialogContent size="sm">
            <DialogHeader>
              <div>
                <DialogTitle>{user.email ? '更换邮箱' : '绑定邮箱'}</DialogTitle>
                <DialogDescription>验证新邮箱后完成绑定。</DialogDescription>
              </div>
              <DialogClose aria-label="关闭" disabled={bindEmailMutation.isPending} />
            </DialogHeader>
            <div className={styles.DialogBody}>
              <EmailOtpForm
                idPrefix="settings-email"
                labeled={false}
                autoFocus
                email={email}
                code={emailCode}
                targetSchema={Email}
                codeMaxLength={EMAIL_OTP_CODE_LENGTH}
                disabled={bindEmailMutation.isPending}
                emailLabel="新邮箱"
                codeLabel="邮箱验证码"
                emailPlaceholder="新邮箱"
                codePlaceholder="6位验证码"
                sendButtonVariant="primary"
                onEmailChange={setEmail}
                onCodeChange={setEmailCode}
                sendCode={(nextEmail) => sendEmailMutation.mutateAsync(nextEmail)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={bindEmailMutation.isPending}
                onClick={() => handleEmailOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={bindEmailMutation.isPending}
                disabled={!email.trim() || !emailCode.trim()}
                onClick={() => handleBindEmail()}
              >
                确定
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
