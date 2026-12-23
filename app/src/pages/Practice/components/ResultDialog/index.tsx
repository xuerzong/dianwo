import type React from 'react'
import { FaBoltLightning } from 'react-icons/fa6'
import { TargetIcon } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@dianwo.co/ui'
import { getCdnUrl } from '@/lib/cdn'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface ResultDialogProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onOk?: () => void
  onContinue?: () => void
  continueLabel?: string
  correctRate?: string
  maxComboCount?: number
}

export const ResultDialog: React.FC<ResultDialogProps> = ({
  open,
  onOpenChange,
  onOk,
  onContinue,
  continueLabel,
  correctRate = '0',
  maxComboCount = 0,
}) => {
  const t = useTranslate()

  return (
    <Dialog open={Boolean(open)} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        className={s.ResultDialog}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <DialogDescription className="sr-only">{t('practice.resultTitle')}</DialogDescription>
        <img src={getCdnUrl('/imgs/partying-face.png')} className={s.ResultDialogIcon} alt="" />
        <DialogTitle className={s.ResultDialogTitle}>{t('practice.resultTitle')}</DialogTitle>
        <div className={s.Result}>
          <div className={cx(s.ResultAccuracyRate, s.ResultData)}>
            <div className={s.ResultDataKey}>{t('practice.resultAccuracy')}</div>
            <div className={s.ResultDataValue}>
              <TargetIcon className={s.ResultDataIcon} />
              <span>{correctRate}%</span>
            </div>
          </div>
          <div className={cx(s.ResultComboCount, s.ResultData)}>
            <div className={s.ResultDataKey}>{t('practice.resultMaxCombo')}</div>
            <div className={s.ResultDataValue}>
              <FaBoltLightning className={s.ResultDataIcon} />
              <span>{maxComboCount}</span>
            </div>
          </div>
        </div>

        <div className={s.ResultDialogActions}>
          <Button variant="primary" onClick={onContinue}>
            {continueLabel ?? t('practice.resultContinue')}
          </Button>
          <Button variant="secondary" onClick={onOk}>
            {t('common.back')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
