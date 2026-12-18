import type React from 'react'
import { Toaster as SonnerToaster } from 'sonner'
import { useApp } from '@/context/AppContext'
import s from './index.module.less'

export const Toaster: React.FC = () => {
  const { settings } = useApp()

  return (
    <SonnerToaster
      position="top-center"
      theme={settings.theme}
      richColors
      duration={3000}
      className={s.Toaster}
      icons={{
        success: null,
        error: null,
        info: null,
        warning: null,
        loading: null,
      }}
    />
  )
}
