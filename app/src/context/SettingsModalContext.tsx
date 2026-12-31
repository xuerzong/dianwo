import React, { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useEmbed } from '@/context/EmbedContext'
import { useDialogRoute } from '@/hooks/useDialogRoute'
import { useIsMobileViewport } from '@/hooks/useIsMobileViewport'
import type { SettingsTab } from '@/types'

interface SettingsModalContextValue {
  openSettings: (tab?: SettingsTab) => void
  closeSettings: () => void
  leaveMobileSettings: () => void
  mobileInitialTab: SettingsTab | null
  mobileSettingsOverlay: boolean
  clearMobileInitialTab: () => void
}

const isPracticeLikeRoute = (pathname: string): boolean => {
  return pathname.startsWith('/practice/') || pathname.startsWith('/spell') || pathname.startsWith('/review')
}

const SettingsModalContext = createContext<SettingsModalContextValue | null>(null)

const SettingsModal = lazy(async () => {
  const module = await import('@/components/SettingsModal')
  return { default: module.SettingsModal }
})

const MobileSettingsOverlay = lazy(async () => {
  const module = await import('@/components/MobileSettingsOverlay')
  return { default: module.MobileSettingsOverlay }
})

interface SettingsModalProviderProps {}

export const SettingsModalProvider: React.FC<
  React.PropsWithChildren<SettingsModalProviderProps>
> = ({ children }) => {
  const mobile = useIsMobileViewport()
  const { embedded } = useEmbed()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<SettingsTab>('appearance')
  const [mobileInitialTab, setMobileInitialTab] = useState<SettingsTab | null>(null)
  const [desktopModalMounted, setDesktopModalMounted] = useState(false)
  const settingsDialog = useDialogRoute('settings')
  const mobileSettingsOverlay = settingsDialog.open

  const openSettings = useCallback(
    (nextTab?: SettingsTab) => {
      if (mobile) {
        setOpen(false)
        setMobileInitialTab(nextTab ?? null)
        if (isPracticeLikeRoute(location.pathname)) {
          settingsDialog.openDialog()
          return
        }
        if (location.pathname !== '/settings') {
          navigate('/settings')
        }
        return
      }
      setTab(nextTab ?? 'appearance')
      setOpen(true)
    },
    [location.pathname, mobile, navigate, settingsDialog]
  )

  const closeSettings = useCallback(() => {
    setOpen(false)
  }, [])

  const closeMobileSettingsOverlay = useCallback(() => {
    setMobileInitialTab(null)
    settingsDialog.closeDialog()
  }, [settingsDialog])

  const leaveMobileSettings = useCallback(() => {
    if (mobileSettingsOverlay) {
      closeMobileSettingsOverlay()
      return
    }
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (!embedded && index > 0) {
      navigate(-1)
      return
    }
    navigate('/')
  }, [closeMobileSettingsOverlay, embedded, mobileSettingsOverlay, navigate])

  const clearMobileInitialTab = useCallback(() => {
    setMobileInitialTab(null)
  }, [])

  useEffect(() => {
    if (!mobile) {
      closeMobileSettingsOverlay()
    }
  }, [closeMobileSettingsOverlay, mobile])

  useEffect(() => {
    if (open) {
      setDesktopModalMounted(true)
    }
  }, [open])

  const value = useMemo<SettingsModalContextValue>(
    () => ({
      openSettings,
      closeSettings,
      leaveMobileSettings,
      mobileInitialTab,
      mobileSettingsOverlay,
      clearMobileInitialTab,
    }),
    [
      clearMobileInitialTab,
      closeSettings,
      leaveMobileSettings,
      mobileInitialTab,
      mobileSettingsOverlay,
      openSettings,
    ]
  )

  return (
    <SettingsModalContext.Provider value={value}>
      {children}
      {!mobile && desktopModalMounted ? (
        <Suspense fallback={null}>
          <SettingsModal open={open} tab={tab} onTabChange={setTab} onClose={closeSettings} />
        </Suspense>
      ) : null}
      {mobile ? (
        <Suspense fallback={null}>
          <MobileSettingsOverlay />
        </Suspense>
      ) : null}
    </SettingsModalContext.Provider>
  )
}

export const useSettingsModal = (): SettingsModalContextValue => {
  const value = useContext(SettingsModalContext)
  if (!value) {
    throw new Error('useSettingsModal must be used inside <SettingsModalProvider>')
  }
  return value
}
