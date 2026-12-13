import type React from 'react'
import { Dialog } from 'radix-ui'
import { Button } from '@/components/base/Button'
import { DialogContent, DialogOverlay } from '@/components/base/Dialog'
import { getCdnUrl } from '@/lib/cdn'
import { useDialogZIndex } from '@/hooks/useDialogZIndex'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

interface LeaveDialogProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onOk?: () => void
  onCancel?: () => void
}

export const LeaveDialog: React.FC<LeaveDialogProps> = ({ open, onOpenChange, onOk, onCancel }) => {
  const t = useTranslate()
  const zIndex = useDialogZIndex(Boolean(open))

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <DialogOverlay zIndex={zIndex} />
        <DialogContent
          className={s.LeaveDialog}
          zIndex={zIndex + 1}
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <Dialog.Description className="sr-only">{t('practice.leaveCry')}</Dialog.Description>
          <img
            src={getCdnUrl('/imgs/loudly-crying-face.png')}
            className={s.LeaveDialogIcon}
            alt=""
          />
          <Dialog.Title className={s.LeaveDialogTitle}>{t('practice.leaveCry')}</Dialog.Title>

          <div className={s.LeaveDialogActions}>
            <Button variant="primary" onClick={onCancel}>
              {t('practice.leaveStay')}
            </Button>
            <Button variant="secondary" onClick={onOk}>
              {t('practice.leaveQuit')}
            </Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
