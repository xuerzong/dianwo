import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { SettingsModal } from '@/components/SettingsModal'
import type { SettingsTab } from '@/types'

interface SettingsModalContextValue {
  openSettings: (tab?: SettingsTab) => void
  closeSettings: () => void
}

const SettingsModalContext = createContext<SettingsModalContextValue | null>(null)

interface SettingsModalProviderProps {}

export const SettingsModalProvider: React.FC<
  React.PropsWithChildren<SettingsModalProviderProps>
> = ({ children }) => {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<SettingsTab>('appearance')

  const openSettings = useCallback((nextTab: SettingsTab = 'appearance') => {
    setTab(nextTab)
    setOpen(true)
  }, [])

  const closeSettings = useCallback(() => setOpen(false), [])

  const value = useMemo<SettingsModalContextValue>(
    () => ({ openSettings, closeSettings }),
    [closeSettings, openSettings]
  )

  return (
    <SettingsModalContext.Provider value={value}>
      {children}
      <SettingsModal open={open} tab={tab} onTabChange={setTab} onClose={closeSettings} />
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
