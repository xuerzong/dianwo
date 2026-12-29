import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { BackButton } from '@/components/BackButton'
import { AccountSettings } from '@/components/SettingsModal/AccountSettings'
import { AppearanceSettings } from '@/components/SettingsModal/AppearanceSettings'
import { CloudSyncSettings } from '@/components/SettingsModal/CloudSyncSettings'
import { KeyboardSettings } from '@/components/SettingsModal/KeyboardSettings'
import { ModelsSettings } from '@/components/SettingsModal/ModelsSettings'
import { SoundSettings } from '@/components/SettingsModal/SoundSettings'
import { UpdateSettings } from '@/components/SettingsModal/UpdateSettings'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { getSettingsTabGroups } from '@/lib/settings-tabs'
import { useTranslate } from '@/services/i18n'
import type { SettingsTab } from '@/types'
import s from './index.module.less'

const renderTabContent = (tab: SettingsTab | null): React.ReactNode => {
  if (tab === 'appearance') {
    return <AppearanceSettings />
  }
  if (tab === 'sound') {
    return <SoundSettings />
  }
  if (tab === 'models') {
    return <ModelsSettings />
  }
  if (tab === 'keyboard') {
    return <KeyboardSettings />
  }
  if (tab === 'updates') {
    return <UpdateSettings />
  }
  if (tab === 'account') {
    return <AccountSettings />
  }
  if (tab === 'cloudSync') {
    return <CloudSyncSettings />
  }
  return null
}

const SettingsPage: React.FC = () => {
  const t = useTranslate()
  const { mobileInitialTab, mobileSettingsOverlay, clearMobileInitialTab, leaveMobileSettings } =
    useSettingsModal()
  const [activeTab, setActiveTab] = useState<SettingsTab | null>(null)
  const openedWithTabRef = useRef(false)
  const tabGroups = getSettingsTabGroups()

  useEffect(() => {
    if (!mobileInitialTab) {
      return
    }
    openedWithTabRef.current = true
    setActiveTab(mobileInitialTab)
    clearMobileInitialTab()
  }, [clearMobileInitialTab, mobileInitialTab])

  useEffect(() => {
    const main = document.querySelector('main')
    main?.scrollTo({ top: 0, behavior: 'auto' })
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [activeTab])

  const handleBack = () => {
    if (activeTab && !openedWithTabRef.current) {
      setActiveTab(null)
      return
    }
    openedWithTabRef.current = false
    setActiveTab(null)
    leaveMobileSettings()
  }

  return (
    <div className={s.Page}>
      <header
        className={s.Header}
        data-overlay={mobileSettingsOverlay ? 'true' : undefined}
      >
        <BackButton onClick={() => handleBack()} />
        <h1 className={s.Title}>{t('settings.title')}</h1>
      </header>

      {activeTab ? (
        <div className={s.Content}>{renderTabContent(activeTab)}</div>
      ) : (
        <nav className={s.Menu} aria-label={t('settings.title')}>
          {tabGroups.map((group) => {
            return (
              <div key={group.map((tab) => tab.key).join('-')} className={s.Card}>
                {group.map(({ key, label, icon: Icon }) => {
                  return (
                    <button
                      key={key}
                      type="button"
                      className={s.MenuItem}
                      onClick={() => setActiveTab(key)}
                    >
                      <Icon className={s.MenuIcon} />
                      <span className={s.MenuLabel}>{label}</span>
                      <ChevronRight className={s.Chevron} />
                    </button>
                  )
                })}
              </div>
            )
          })}
        </nav>
      )}
    </div>
  )
}

export default SettingsPage
