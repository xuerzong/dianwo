import type React from 'react'
import { useEffect } from 'react'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@dianwo.co/ui'
import { getSettingsTabs } from '@/lib/settings-tabs'
import { useTranslate } from '@/services/i18n'
import type { SettingsTab } from '@/types'
import { cx } from '@/utils'
import { AccountSettings } from './AccountSettings'
import { AppearanceSettings } from './AppearanceSettings'
import { CloudSyncSettings } from './CloudSyncSettings'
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
  const tabs = getSettingsTabs()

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
            {tab === 'cloudSync' && <CloudSyncSettings />}
            {tab === 'account' && <AccountSettings />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
