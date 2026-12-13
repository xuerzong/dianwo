import type React from 'react'
import { Dialog } from 'radix-ui'
import { AlertTriangle, LoaderCircle, X } from 'lucide-react'
import { Button } from '@/components/base/Button'
import { useDialogZIndex } from '@/hooks/useDialogZIndex'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description?: string
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  const t = useTranslate()
  const zIndex = useDialogZIndex(open)

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Overlay} style={{ zIndex }} />
        <Dialog.Content className={s.Dialog} style={{ zIndex: zIndex + 1 }}>
          <div className={cx(s.Icon, danger && s.IconDanger)}>
            <AlertTriangle size={22} />
          </div>

          <Dialog.Title className={s.Title}>{title}</Dialog.Title>
          <Dialog.Description className={description ? s.Description : 'sr-only'}>
            {description ?? title}
          </Dialog.Description>

          <Dialog.Close asChild>
            <button className={s.Close} aria-label={t('common.close')} disabled={busy}>
              <X size={16} />
            </button>
          </Dialog.Close>

          <div className={s.Actions}>
            <Button variant="ghost" onClick={onCancel} disabled={busy}>
              {cancelLabel ?? t('common.cancel')}
            </Button>
            <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
              {busy && <LoaderCircle size={15} className={s.Spin} />}
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
