'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LogOut } from 'lucide-react'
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
  PhoneOtpForm,
  toast,
} from '@dianwo.co/ui'
import {
  EMAIL_OTP_CODE_LENGTH,
  Email,
  EmailOtpFormData,
  PHONE_OTP_CODE_LENGTH,
  PhoneNumber,
  PhoneOtpFormData,
  ProfileFormData,
  readSchemaMessage,
} from '@/lib/schemas'
import {
  bindPhone,
  changeEmail,
  sendChangeEmailOtp,
  fetchAuthMethods,
  sendPhoneOtp,
  signOut,
  updateProfile,
  type AuthUser,
} from '@/services/auth'
import { UserAvatar } from '@/components/UserAvatar'
import styles from './index.module.less'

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

  const methodsQuery = useQuery({
    queryKey: ['auth', 'methods'],
    queryFn: fetchAuthMethods,
  })
  const phoneOtpEnabled = methodsQuery.data?.phoneOtp === true
  const emailOtpEnabled = methodsQuery.data?.emailOtp === true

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
