import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { MobileSettingsOverlay } from '@/components/MobileSettingsOverlay'
import { SettingsModal } from '@/components/SettingsModal'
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

export const SettingsModalProvider: React.FC<
  React.PropsWithChildren<SettingsModalProviderProps>
> = ({ children }) => {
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

export const useSettingsModal = (): SettingsModalContextValue => {
  const value = useContext(SettingsModalContext)
  if (!value) {
    throw new Error('useSettingsModal must be used inside <SettingsModalProvider>')
  }
  return value
}
