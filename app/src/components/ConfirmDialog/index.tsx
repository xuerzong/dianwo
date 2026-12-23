import type React from 'react'
import { AlertTriangle } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Spinner,
} from '@dianwo.co/ui'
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

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()} mobilePresentation="center">
      <DialogContent size="md" className={s.Dialog}>
        <div className={cx(s.Icon, danger && s.IconDanger)}>
          <AlertTriangle />
        </div>

        <DialogTitle className={s.Title}>{title}</DialogTitle>
        <DialogDescription className={description ? s.Description : 'sr-only'}>
          {description ?? title}
        </DialogDescription>

        <DialogClose className={s.Close} aria-label={t('common.close')} disabled={busy} />

        <DialogFooter align="center" className={s.Actions}>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            className={danger ? s.DangerButton : undefined}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy && <Spinner />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
