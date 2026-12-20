import type { Metadata } from 'next'
import type React from 'react'
import { LoginForm } from '@/components/LoginForm'

export const metadata: Metadata = {
  title: '登录 — Dianwo 英语',
  description: '使用邮箱和密码登录 Dianwo 英语。',
}

interface LoginPageProps {
  searchParams: Promise<{
    desktop?: string | string[]
  }>
}

const readDesktopFlag = (value: string | string[] | undefined): boolean => {
  if (Array.isArray(value)) {
    return value.includes('1')
  }
  return value === '1'
}

const LoginPage: React.FC<LoginPageProps> = async ({ searchParams }) => {
  const params = await searchParams
  return <LoginForm desktop={readDesktopFlag(params.desktop)} />
}

export default LoginPage
