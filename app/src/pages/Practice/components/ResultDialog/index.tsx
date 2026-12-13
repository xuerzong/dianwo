import type React from 'react'
import { Dialog } from 'radix-ui'
import { FaBoltLightning, FaLightbulb, FaRegLightbulb } from 'react-icons/fa6'
import { TargetIcon } from 'lucide-react'
import { Button } from '@/components/base/Button'
import { DialogContent, DialogOverlay } from '@/components/base/Dialog'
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
  newWordCount?: number
  reviewWordCount?: number
  maxComboCount?: number
}

export const ResultDialog: React.FC<ResultDialogProps> = ({
  open,
  onOpenChange,
  onOk,
  onContinue,
  continueLabel,
  correctRate = '0',
  newWordCount = 0,
  reviewWordCount = 0,
  maxComboCount = 0,
}) => {
  const t = useTranslate()

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <DialogOverlay />
        <DialogContent
          className={s.ResultDialog}
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <Dialog.Description className="sr-only">{t('practice.resultTitle')}</Dialog.Description>
          <img src={getCdnUrl('/imgs/partying-face.png')} className={s.ResultDialogIcon} alt="" />
          <Dialog.Title className={s.ResultDialogTitle}>{t('practice.resultTitle')}</Dialog.Title>
          <div className={s.Result}>
            <div className={cx(s.ResultNewWord, s.ResultData)}>
              <div className={s.ResultDataKey}>{t('practice.resultNewWord')}</div>
              <div className={s.ResultDataValue}>
                <FaRegLightbulb className={s.ResultDataIcon} />
                <span>{newWordCount}</span>
              </div>
            </div>
            <div className={cx(s.ResultReviewWord, s.ResultData)}>
              <div className={s.ResultDataKey}>{t('practice.resultReviewWord')}</div>
              <div className={s.ResultDataValue}>
                <FaLightbulb className={s.ResultDataIcon} />
                <span>{reviewWordCount}</span>
              </div>
            </div>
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
              {t('practice.resultHome')}
            </Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
