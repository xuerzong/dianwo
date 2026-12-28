import type React from 'react'
import { useEffect } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Gauge,
  Keyboard,
  Trophy,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button, Checkbox, Field } from '@dianwo.co/ui'
import { PlayIcon } from '@/components/PlayIcon'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { usePronunciation } from '@/hooks/usePronunciation'
import { useTranslate } from '@/services/i18n'
import type { AppSettings } from '@/types'
import { cx } from '@/utils'
import s from './index.module.less'

const DEFAULT_VOICE = 'af_heart'

type VolumeKey = 'keyboardVolume' | 'successVolume' | 'failureVolume' | 'completeVolume'

export const SoundSettings: React.FC = () => {
  const t = useTranslate()
  const { models, settings, updateSettings, refreshModels } = useApp()
  const { openSettings } = useSettingsModal()

  const {
    play,
    loading: testing,
    playing: testPlaying,
    error: testError,
    errorCode: testErrorCode,
  } = usePronunciation({
    voice: DEFAULT_VOICE,
    speed: settings.speed,
  })

  const kokoroReady = models?.kokoro.available ?? false

  useEffect(() => {
    if (!testError) {
      return
    }
    if (testErrorCode === 'tts_unavailable') {
      refreshModels()
      openSettings('models')
      return
    }
    toast.error(testError, { id: 'models-test-error' })
  }, [openSettings, refreshModels, testError, testErrorCode])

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
      icon: <Keyboard />,
    },
    {
      key: 'successVolume',
      label: t('settings.soundSuccess'),
      description: t('settings.soundSuccessDesc'),
      icon: <CheckCircle2 />,
    },
    {
      key: 'failureVolume',
      label: t('settings.soundFailure'),
      description: t('settings.soundFailureDesc'),
      icon: <AlertCircle />,
    },
    {
      key: 'completeVolume',
      label: t('settings.soundComplete'),
      description: t('settings.soundCompleteDesc'),
      icon: <Trophy />,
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

      <Checkbox
        className={s.ToggleRow}
        checked={settings.soundEnabled}
        onCheckedChange={(checked) => updateSettings({ soundEnabled: checked })}
      >
        <span>
          <strong>{t('settings.soundTitle')}</strong>
          <small>{t('settings.soundDesc')}</small>
        </span>
      </Checkbox>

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
            <Gauge />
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
            aria-busy={testing}
            onClick={() => {
              if (!kokoroReady) {
                openSettings('models')
                return
              }
              play(t('models.testText'))
            }}
            disabled={testing}
          >
            <PlayIcon loading={testing} playing={testPlaying} />
            {testing ? t('models.testing') : t('models.testVoice')}
          </Button>
        </div>
      </div>
    </section>
  )
}
