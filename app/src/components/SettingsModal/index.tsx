import type React from 'react'
import { useEffect } from 'react'
import { BoxIcon, Keyboard as KeyboardIcon, Palette, RefreshCw, Volume2, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Button } from '@dianwo/ui'
import { useDialogZIndex } from '@/hooks/useDialogZIndex'
import { useTranslate } from '@/services/i18n'
import type { SettingsTab } from '@/types'
import { cx } from '@/utils'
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
  const zIndex = useDialogZIndex(open)
  const tabs: Array<{
    key: SettingsTab
    label: string
    icon: React.ComponentType<{ size?: number }>
  }> = [
    { key: 'appearance', label: t('settings.tabAppearance'), icon: Palette },
    { key: 'sound', label: t('settings.tabSound'), icon: Volume2 },
    { key: 'models', label: t('settings.tabModels'), icon: BoxIcon },
    { key: 'keyboard', label: t('settings.tabKeyboard'), icon: KeyboardIcon },
    { key: 'updates', label: t('settings.tabUpdates'), icon: RefreshCw },
  ]

  useEffect(() => {
    if (!open) return
    document.body.dataset.modalOpen = 'true'
    return () => {
      delete document.body.dataset.modalOpen
    }
  }, [open])

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Overlay} style={{ zIndex }} />
        <Dialog.Content className={s.Dialog} style={{ zIndex: zIndex + 1 }}>
          <Dialog.Description className="sr-only">{t('settings.title')}</Dialog.Description>
          <header className={s.Header}>
            <Dialog.Title className={s.Title}>{t('settings.title')}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" icon size="sm" aria-label={t('settings.close')}>
                <X size={16} />
              </Button>
            </Dialog.Close>
          </header>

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
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
