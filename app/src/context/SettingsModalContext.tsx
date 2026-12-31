import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { MobileSettingsOverlay } from '@/components/MobileSettingsOverlay'
import { SettingsModal } from '@/components/SettingsModal'
import { useDialogRoute } from '@/hooks/useDialogRoute'
import { useIsMobileViewport } from '@/hooks/useIsMobileViewport'
import { isSettingsTab, readSettingsTabParam } from '@/lib/settings-tabs'
import { isSettingsWindow } from '@/lib/window'
import type { SettingsTab } from '@/types'
import { isMobile, isTauri } from '@/utils'

interface SettingsModalContextValue {
  openSettings: (tab?: SettingsTab) => void
  closeSettings: () => void
  leaveMobileSettings: () => void
  mobileInitialTab: SettingsTab | null
  mobileSettingsOverlay: boolean
  clearMobileInitialTab: () => void
}

const isPracticeLikeRoute = (): boolean => {
  const hash = window.location.hash
  return hash.startsWith('#/practice/') || hash.startsWith('#/spell') || hash.startsWith('#/review')
}

const leaveSettingsRoute = () => {
  const index = (window.history.state as { idx?: number } | null)?.idx ?? 0
  if (index > 0) {
    window.history.back()
    return
  }
  window.location.hash = '#/'
}

const SettingsModalContext = createContext<SettingsModalContextValue | null>(null)

interface SettingsModalProviderProps {}

const SettingsWindowProvider: React.FC<React.PropsWithChildren<SettingsModalProviderProps>> = ({
  children,
}) => {
  const [tab, setTab] = useState<SettingsTab>(readSettingsTabParam)

  const openSettings = useCallback((nextTab?: SettingsTab) => {
    setTab(nextTab ?? 'appearance')
  }, [])

  const closeSettings = useCallback(() => {
    getCurrentWindow()
      .close()
      .catch((error) => {
        console.error('[window] close settings failed', error)
      })
  }, [])

  const leaveMobileSettings = useCallback(() => {
    closeSettings()
  }, [closeSettings])

  const clearMobileInitialTab = useCallback(() => {}, [])

  useEffect(() => {
    document.title = '设置'
    let disposed = false
    let unlisten: (() => void) | undefined
    listen<string>('settings://open', (event) => {
      if (isSettingsTab(event.payload)) {
        setTab(event.payload)
      }
    })
      .then((dispose) => {
        if (disposed) {
          dispose()
          return
        }
        unlisten = dispose
      })
      .catch((error) => {
        console.error('[settings] listen for tab failed', error)
      })
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  const value = useMemo<SettingsModalContextValue>(
    () => ({
      openSettings,
      closeSettings,
      leaveMobileSettings,
      mobileInitialTab: null,
      mobileSettingsOverlay: false,
      clearMobileInitialTab,
    }),
    [clearMobileInitialTab, closeSettings, leaveMobileSettings, openSettings]
  )

  return (
    <SettingsModalContext.Provider value={value}>
      {children}
      <SettingsModal variant="window" open tab={tab} onTabChange={setTab} onClose={closeSettings} />
    </SettingsModalContext.Provider>
  )
}

const MainSettingsModalProvider: React.FC<React.PropsWithChildren<SettingsModalProviderProps>> = ({
  children,
}) => {
  const mobile = useIsMobileViewport()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<SettingsTab>('appearance')
  const [mobileInitialTab, setMobileInitialTab] = useState<SettingsTab | null>(null)
  const settingsDialog = useDialogRoute('settings')
  const mobileSettingsOverlay = settingsDialog.open

  const openSettings = useCallback(
    (nextTab?: SettingsTab) => {
      if (mobile) {
        setOpen(false)
        setMobileInitialTab(nextTab ?? null)
        if (isPracticeLikeRoute()) {
          settingsDialog.openDialog()
          return
        }
        if (window.location.hash !== '#/settings') {
          window.location.hash = '#/settings'
        }
        return
      }
      if (isTauri() && !isMobile()) {
        invoke('open_settings_window', { tab: nextTab ?? 'appearance' }).catch(() => {
          setTab(nextTab ?? 'appearance')
          setOpen(true)
        })
        return
      }
      setTab(nextTab ?? 'appearance')
      setOpen(true)
    },
    [mobile, settingsDialog]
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
    leaveSettingsRoute()
  }, [closeMobileSettingsOverlay, mobileSettingsOverlay])

  const clearMobileInitialTab = useCallback(() => {
    setMobileInitialTab(null)
  }, [])

  useEffect(() => {
    if (!mobile) {
      closeMobileSettingsOverlay()
    }
  }, [closeMobileSettingsOverlay, mobile])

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
      {!mobile && (
        <SettingsModal open={open} tab={tab} onTabChange={setTab} onClose={closeSettings} />
      )}
      {mobile && <MobileSettingsOverlay />}
    </SettingsModalContext.Provider>
  )
}

export const SettingsModalProvider: React.FC<
  React.PropsWithChildren<SettingsModalProviderProps>
> = ({ children }) => {
  if (isSettingsWindow()) {
    return <SettingsWindowProvider>{children}</SettingsWindowProvider>
  }
  return <MainSettingsModalProvider>{children}</MainSettingsModalProvider>
}

export const useSettingsModal = (): SettingsModalContextValue => {
  const value = useContext(SettingsModalContext)
  if (!value) {
    throw new Error('useSettingsModal must be used inside <SettingsModalProvider>')
  }
  return value
}
