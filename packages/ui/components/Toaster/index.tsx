'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { Toaster as SonnerToaster, type ToasterProps } from 'sonner'
import { cx } from '../lib/cx'
import s from './index.module.less'

const DEFAULT_ICONS = {
  success: null,
  error: null,
  info: null,
  warning: null,
  loading: null,
}

const readDocumentTheme = (): ToasterProps['theme'] => {
  if (typeof document === 'undefined') {
    return 'system'
  }
  const value = document.documentElement.dataset.theme
  if (value === 'light' || value === 'dark' || value === 'system') {
    return value
  }
  return 'system'
}

export type { ToasterProps }

export const Toaster: React.FC<ToasterProps> = ({ className, icons, theme, ...props }) => {
  const [documentTheme, setDocumentTheme] = useState<ToasterProps['theme']>('system')

  useEffect(() => {
    const syncTheme = () => {
      setDocumentTheme(readDocumentTheme())
    }
    syncTheme()
    const observer = new MutationObserver(syncTheme)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
    return () => {
      observer.disconnect()
    }
  }, [])

  return (
    <SonnerToaster
      position="top-center"
      theme={theme ?? documentTheme}
      richColors
      duration={3000}
      className={cx(s.Toaster, className)}
      icons={icons ?? DEFAULT_ICONS}
      {...props}
    />
  )
}
