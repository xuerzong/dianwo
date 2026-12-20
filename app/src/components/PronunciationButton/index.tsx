import type React from 'react'
import { LoaderCircle, Volume2 } from 'lucide-react'
import { Button } from '@dianwo.co/ui'
import { usePlayText } from '@/hooks/usePlayText'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface PronunciationButtonProps {
  text: string
}

export const PronunciationButton: React.FC<PronunciationButtonProps> = ({ text }) => {
  const t = useTranslate()
  const { play, loading, ttsReady } = usePlayText()

  return (
    <Button
      variant="ghost"
      icon
      size="sm"
      className={s.Button}
      aria-label={t('common.playAudio')}
      title={ttsReady ? t('common.playAudio') : t('practice.ttsMissing')}
      disabled={!ttsReady || loading}
      onClick={() => play(text)}
    >
      {loading ? <LoaderCircle className={cx(s.Icon, s.Spin)} /> : <Volume2 className={s.Icon} />}
    </Button>
  )
}
