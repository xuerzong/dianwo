'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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
  Input,
  toast,
} from '@dianwo/ui'
import {
  bindPhone,
  changeEmail,
  sendChangeEmailOtp,
  sendPhoneOtp,
  signOut,
  updateProfile,
  type AuthUser,
} from '@/services/auth'
import { UserAvatar } from '@/components/UserAvatar'
import styles from './index.module.less'

const PHONE_REG = /^1[3-9]\d{9}$/
const EMAIL_REG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SEND_CODE_INTERVAL = 60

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
  const [phoneCountdown, setPhoneCountdown] = useState(0)
  const [phoneOpen, setPhoneOpen] = useState(false)

  const [email, setEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [emailCountdown, setEmailCountdown] = useState(0)
  const [emailOpen, setEmailOpen] = useState(false)

  useEffect(() => {
    setName(user.name)
  }, [user])

  useEffect(() => {
    if (phoneCountdown <= 0) {
      return
    }
    const timer = window.setTimeout(() => {
      setPhoneCountdown((current) => Math.max(0, current - 1))
    }, 1000)
    return () => {
      window.clearTimeout(timer)
    }
  }, [phoneCountdown])

  useEffect(() => {
    if (emailCountdown <= 0) {
      return
    }
    const timer = window.setTimeout(() => {
      setEmailCountdown((current) => Math.max(0, current - 1))
    }, 1000)
    return () => {
      window.clearTimeout(timer)
    }
  }, [emailCountdown])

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
    onSuccess: () => {
      setPhoneCountdown(SEND_CODE_INTERVAL)
      toast.success('验证码已发送，请注意查收')
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '验证码发送失败。'))
    },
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
    onSuccess: () => {
      setEmailCountdown(SEND_CODE_INTERVAL)
      toast.success('验证码已发送，请注意查收')
    },
    onError: (nextError) => {
      toast.error(readErrorMessage(nextError, '验证码发送失败。'))
    },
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
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast.error('请输入昵称。')
      return
    }
    profileMutation.mutate({ name: trimmedName })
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

  const handleSendPhoneCode = () => {
    if (sendPhoneMutation.isPending || phoneCountdown > 0) {
      return
    }
    const normalized = phoneNumber.trim()
    if (!PHONE_REG.test(normalized)) {
      toast.error('请输入正确的手机号。')
      return
    }
    sendPhoneMutation.mutate(normalized)
  }

  const handleBindPhone = () => {
    if (bindPhoneMutation.isPending) {
      return
    }
    const normalized = phoneNumber.trim()
    if (!PHONE_REG.test(normalized)) {
      toast.error('请输入正确的手机号。')
      return
    }
    if (!/^\d{4}$/.test(phoneCode.trim())) {
      toast.error('请输入4位验证码。')
      return
    }
    bindPhoneMutation.mutate({ phoneNumber: normalized, code: phoneCode.trim() })
  }

  const handleSendEmailCode = () => {
    if (sendEmailMutation.isPending || emailCountdown > 0) {
      return
    }
    const normalized = email.trim().toLowerCase()
    if (!EMAIL_REG.test(normalized)) {
      toast.error('请输入正确的邮箱。')
      return
    }
    sendEmailMutation.mutate(normalized)
  }

  const handleBindEmail = () => {
    if (bindEmailMutation.isPending) {
      return
    }
    const normalized = email.trim().toLowerCase()
    if (!EMAIL_REG.test(normalized)) {
      toast.error('请输入正确的邮箱。')
      return
    }
    if (!/^\d{6}$/.test(emailCode.trim())) {
      toast.error('请输入6位验证码。')
      return
    }
    bindEmailMutation.mutate({ email: normalized, code: emailCode.trim() })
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

      <section className={styles.Card} aria-label="退出登录">
        <div className={styles.CardHeadRow}>
          <div className={styles.CardHead}>
            <h2 className={styles.CardTitle}>退出登录</h2>
            <p className={styles.CardDescription}>退出当前账号，返回本地模式。</p>
          </div>
          <Button
            type="button"
            variant="danger"
            size="sm"
            className={styles.CardAction}
            loading={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
          >
            <LogOut className={styles.LogoutIcon} />
            退出登录
          </Button>
        </div>
      </section>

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
            <Input
              autoFocus
              value={phoneNumber}
              maxLength={11}
              inputMode="tel"
              placeholder="新手机号"
              aria-label="新手机号"
              onChange={(event) => setPhoneNumber(event.target.value)}
            />
            <div className={styles.Row}>
              <Input
                value={phoneCode}
                maxLength={4}
                inputMode="numeric"
                placeholder="4位验证码"
                aria-label="手机验证码"
                onChange={(event) => setPhoneCode(event.target.value)}
              />
              <Button
                type="button"
                variant="primary"
                loading={sendPhoneMutation.isPending}
                disabled={phoneCountdown > 0}
                onClick={() => handleSendPhoneCode()}
              >
                {phoneCountdown > 0 ? `${phoneCountdown}s` : '获取验证码'}
              </Button>
            </div>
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
            <Input
              autoFocus
              value={email}
              maxLength={254}
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="新邮箱"
              aria-label="新邮箱"
              onChange={(event) => setEmail(event.target.value)}
            />
            <div className={styles.Row}>
              <Input
                value={emailCode}
                maxLength={6}
                inputMode="numeric"
                placeholder="6位验证码"
                aria-label="邮箱验证码"
                onChange={(event) => setEmailCode(event.target.value)}
              />
              <Button
                type="button"
                variant="primary"
                loading={sendEmailMutation.isPending}
                disabled={emailCountdown > 0}
                onClick={() => handleSendEmailCode()}
              >
                {emailCountdown > 0 ? `${emailCountdown}s` : '获取验证码'}
              </Button>
            </div>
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
    </div>
  )
}
