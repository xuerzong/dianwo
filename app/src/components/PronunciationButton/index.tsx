import type React from 'react'
import { Button } from '@dianwo.co/ui'
import { PlayIcon } from '@/components/PlayIcon'
import { usePlayText } from '@/hooks/usePlayText'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

interface PronunciationButtonProps {
  text: string
}

export const PronunciationButton: React.FC<PronunciationButtonProps> = ({ text }) => {
  const t = useTranslate()
  const { play, loadingText, playingText, ttsReady } = usePlayText()
  const loading = loadingText === text
  const playing = playingText === text

  return (
    <Button
      variant="ghost"
      icon
      size="sm"
      className={s.Button}
      aria-label={t('common.playAudio')}
      aria-busy={loading}
      title={ttsReady ? t('common.playAudio') : t('practice.ttsMissing')}
      disabled={!ttsReady || loading}
      onClick={() => play(text)}
    >
      <PlayIcon className={s.Icon} loading={loading} playing={playing} />
    </Button>
  )
}
