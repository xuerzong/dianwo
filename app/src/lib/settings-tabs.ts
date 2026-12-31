import type React from 'react'
import {
  BoxIcon,
  Cloud,
  Keyboard as KeyboardIcon,
  Palette,
  RefreshCw,
  UserRound,
  Volume2,
} from 'lucide-react'
import { translate } from '@/services/i18n'
import type { SettingsTab } from '@/types'

export interface SettingsTabItem {
  key: SettingsTab
  label: string
  icon: React.ComponentType<{ className?: string }>
}

const SETTINGS_TAB_GROUPS: SettingsTab[][] = [
  ['account'],
  ['appearance', 'sound', 'models', 'keyboard'],
  ['cloudSync', 'updates'],
]

const SETTINGS_TABS: SettingsTab[] = [
  'account',
  'appearance',
  'sound',
  'models',
  'keyboard',
  'cloudSync',
  'updates',
]

export const isSettingsTab = (value: string | null | undefined): value is SettingsTab => {
  return SETTINGS_TABS.includes(value as SettingsTab)
}

export const readSettingsTabParam = (): SettingsTab => {
  const value = new URLSearchParams(window.location.search).get('settingsTab')
  if (isSettingsTab(value)) {
    return value
  }
  return 'appearance'
}

export const getSettingsTabs = (): SettingsTabItem[] => {
  return [
    { key: 'account', label: translate('settings.tabAccount'), icon: UserRound },
    { key: 'appearance', label: translate('settings.tabAppearance'), icon: Palette },
    { key: 'sound', label: translate('settings.tabSound'), icon: Volume2 },
    { key: 'models', label: translate('settings.tabModels'), icon: BoxIcon },
    { key: 'keyboard', label: translate('settings.tabKeyboard'), icon: KeyboardIcon },
    { key: 'cloudSync', label: translate('settings.tabCloudSync'), icon: Cloud },
    { key: 'updates', label: translate('settings.tabUpdates'), icon: RefreshCw },
  ]
}

export const getSettingsTabGroups = (): SettingsTabItem[][] => {
  const tabs = new Map(getSettingsTabs().map((tab) => [tab.key, tab]))
  return SETTINGS_TAB_GROUPS.map((group) => {
    return group.flatMap((key) => {
      const tab = tabs.get(key)
      if (!tab) {
        return []
      }
      return [tab]
    })
  }).filter((group) => group.length > 0)
}
