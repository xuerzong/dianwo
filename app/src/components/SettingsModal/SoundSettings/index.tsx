import type React from 'react'
import { useEffect } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Gauge,
  Keyboard,
  LoaderCircle,
  Trophy,
  Volume2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button, Field } from '@dianwo/ui'
import { useApp } from '@/context/AppContext'
import { usePronunciation } from '@/hooks/usePronunciation'
import { useTranslate } from '@/services/i18n'
import type { AppSettings } from '@/types'
import { cx } from '@/utils'
import s from './index.module.less'

const DEFAULT_VOICE = 'af_heart'

type VolumeKey = 'keyboardVolume' | 'successVolume' | 'failureVolume' | 'completeVolume'

export const SoundSettings: React.FC = () => {
  const t = useTranslate()
  const { models, settings, updateSettings } = useApp()

  const {
    play,
    loading: testing,
    error: testError,
  } = usePronunciation({
    voice: DEFAULT_VOICE,
    speed: settings.speed,
  })

  const kokoroReady = models?.kokoro.available ?? false

  useEffect(() => {
    if (!testError) return
    toast.error(testError, { id: 'models-test-error' })
  }, [testError])

  const volumes: Array<{
    key: VolumeKey
    label: string
    description: string
    icon: React.ReactNode
  }> = [
    {
      key: 'keyboardVolume',
      label: t('settings.soundKeyboard'),
      description: t('settings.soundKeyboardDesc'),
      icon: <Keyboard size={16} />,
    },
    {
      key: 'successVolume',
      label: t('settings.soundSuccess'),
      description: t('settings.soundSuccessDesc'),
      icon: <CheckCircle2 size={16} />,
    },
    {
      key: 'failureVolume',
      label: t('settings.soundFailure'),
      description: t('settings.soundFailureDesc'),
      icon: <AlertCircle size={16} />,
    },
    {
      key: 'completeVolume',
      label: t('settings.soundComplete'),
      description: t('settings.soundCompleteDesc'),
      icon: <Trophy size={16} />,
    },
  ]

  const setVolume = (key: VolumeKey, value: number) => {
    updateSettings({ [key]: value / 100 } as Partial<AppSettings>)
  }

  return (
    <section className={s.Section}>
      <div className={s.SectionHead}>
        <h3>{t('settings.tabSound')}</h3>
        <p>{t('settings.soundPageDesc')}</p>
      </div>

      <label className={s.ToggleRow}>
        <input
          type="checkbox"
          checked={settings.soundEnabled}
          onChange={(event) => updateSettings({ soundEnabled: event.target.checked })}
        />
        <span>
          <strong>{t('settings.soundTitle')}</strong>
          <small>{t('settings.soundDesc')}</small>
        </span>
      </label>

      <div className={s.VolumeList}>
        {volumes.map((item) => {
          const value = Math.round(settings[item.key] * 100)
          return (
            <div key={item.key} className={cx(s.VolumeRow, !settings.soundEnabled && s.Disabled)}>
              <div className={s.VolumeHead}>
                <span className={s.VolumeIcon}>{item.icon}</span>
                <span className={s.VolumeText}>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
                <span className={s.VolumeValue}>{value}%</span>
              </div>
              <input
                className={s.Range}
                type="range"
                min={0}
                max={100}
                step={1}
                value={value}
                disabled={!settings.soundEnabled}
                aria-label={item.label}
                onChange={(event) => setVolume(item.key, Number(event.target.value))}
              />
            </div>
          )
        })}
      </div>

      <div className={s.VoiceSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.kokoroSettings')}</h4>
        </div>

        <Field
          label={t('models.speedTitle')}
          labelExtra={t('models.speedValue', {
            value: settings.speed.toFixed(2),
          })}
          hint={t('models.speedDesc')}
        >
          <div className={s.RangeRow}>
            <Gauge size={15} />
            <input
              className={s.Range}
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={settings.speed}
              onChange={(event) => updateSettings({ speed: Number(event.target.value) })}
            />
          </div>
        </Field>

        <div className={s.TestRow}>
          <Button
            variant="soft"
            onClick={() => play(t('models.testText'))}
            disabled={!kokoroReady || testing}
          >
            {testing ? <LoaderCircle size={15} className={s.Spin} /> : <Volume2 size={15} />}
            {testing ? t('models.testing') : t('models.testVoice')}
          </Button>
        </div>
      </div>
    </section>
  )
}
