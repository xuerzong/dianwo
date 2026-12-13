import type React from 'react'
import { Toaster as SonnerToaster } from 'sonner'
import { Check, X } from 'lucide-react'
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
        success: <Check size={16} />,
        error: <X size={16} />,
      }}
    />
  )
}
