import type React from 'react'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@dianwo.co/ui'
import { getCdnUrl } from '@/lib/cdn'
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

  return (
    <Dialog open={Boolean(open)} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        className={s.LeaveDialog}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <DialogDescription className="sr-only">{t('practice.leaveCry')}</DialogDescription>
        <img src={getCdnUrl('/imgs/loudly-crying-face.png')} className={s.LeaveDialogIcon} alt="" />
        <DialogTitle className={s.LeaveDialogTitle}>{t('practice.leaveCry')}</DialogTitle>

        <div className={s.LeaveDialogActions}>
          <Button variant="primary" onClick={onCancel}>
            {t('practice.leaveStay')}
          </Button>
          <Button variant="secondary" onClick={onOk}>
            {t('practice.leaveQuit')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
