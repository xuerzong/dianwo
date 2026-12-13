import type React from 'react'
import { useEffect } from 'react'
import { BoxIcon, Keyboard as KeyboardIcon, Palette, RefreshCw, Volume2, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Button } from '@/components/base/Button'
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
              <button
                className={cx(s.Tab, tab === 'appearance' && s.TabActive)}
                onClick={() => onTabChange('appearance')}
              >
                <Palette size={16} />
                {t('settings.tabAppearance')}
              </button>
              <button
                className={cx(s.Tab, tab === 'sound' && s.TabActive)}
                onClick={() => onTabChange('sound')}
              >
                <Volume2 size={16} />
                {t('settings.tabSound')}
              </button>
              <button
                className={cx(s.Tab, tab === 'models' && s.TabActive)}
                onClick={() => onTabChange('models')}
              >
                <BoxIcon size={16} />
                {t('settings.tabModels')}
              </button>
              <button
                className={cx(s.Tab, tab === 'keyboard' && s.TabActive)}
                onClick={() => onTabChange('keyboard')}
              >
                <KeyboardIcon size={16} />
                {t('settings.tabKeyboard')}
              </button>
              <button
                className={cx(s.Tab, tab === 'updates' && s.TabActive)}
                onClick={() => onTabChange('updates')}
              >
                <RefreshCw size={16} />
                {t('settings.tabUpdates')}
              </button>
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
