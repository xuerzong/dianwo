import type React from 'react'
import { useEffect } from 'react'
import { BoxIcon, Keyboard as KeyboardIcon, Palette, RefreshCw, UserRound, Volume2 } from 'lucide-react'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@dianwo.co/ui'
import { useTranslate } from '@/services/i18n'
import type { SettingsTab } from '@/types'
import { cx } from '@/utils'
import { AccountSettings } from './AccountSettings'
import { AppearanceSettings } from './AppearanceSettings'
import { KeyboardSettings } from './KeyboardSettings'
import { ModelsSettings } from './ModelsSettings'
import { SoundSettings } from './SoundSettings'
import { UpdateSettings } from './UpdateSettings'
import s from './index.module.less'

interface SettingsModalProps {
  open: boolean
  tab: SettingsTab
  onTabChange: (tab: SettingsTab) => void
  onClose: () => void
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  tab,
  onTabChange,
  onClose,
}) => {
  const t = useTranslate()
  const tabs: Array<{
    key: SettingsTab
    label: string
    icon: React.ComponentType<{ size?: number }>
  }> = [
    { key: 'account', label: t('settings.tabAccount'), icon: UserRound },
    { key: 'appearance', label: t('settings.tabAppearance'), icon: Palette },
    { key: 'sound', label: t('settings.tabSound'), icon: Volume2 },
    { key: 'models', label: t('settings.tabModels'), icon: BoxIcon },
    { key: 'keyboard', label: t('settings.tabKeyboard'), icon: KeyboardIcon },
    { key: 'updates', label: t('settings.tabUpdates'), icon: RefreshCw },
  ]

  useEffect(() => {
    if (!open) {
      return
    }
    document.body.dataset.modalOpen = 'true'
    return () => {
      delete document.body.dataset.modalOpen
    }
  }, [open])

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="xl" className={s.Dialog}>
        <DialogDescription className="sr-only">{t('settings.title')}</DialogDescription>
        <DialogHeader className={s.Header}>
          <DialogTitle className={s.Title}>{t('settings.title')}</DialogTitle>
          <DialogClose aria-label={t('settings.close')} />
        </DialogHeader>

        <div className={s.Body}>
          <nav className={s.Sider} aria-label={t('settings.title')}>
            {tabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                className={cx(s.Tab, tab === key && s.TabActive)}
                onClick={() => onTabChange(key)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>

          <div className={s.Content}>
            {tab === 'appearance' && <AppearanceSettings />}
            {tab === 'sound' && <SoundSettings />}
            {tab === 'models' && <ModelsSettings />}
            {tab === 'keyboard' && <KeyboardSettings />}
            {tab === 'updates' && <UpdateSettings />}
            {tab === 'account' && <AccountSettings />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
