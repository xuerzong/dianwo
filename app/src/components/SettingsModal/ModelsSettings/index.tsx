import type React from 'react'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, Gauge, LoaderCircle, Volume2 } from 'lucide-react'
import { Button, Field, Input } from '@dianwo/ui'
import { useApp } from '@/context/AppContext'
import { usePronunciation } from '@/hooks/usePronunciation'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

const DEFAULT_VOICE = 'af_heart'

export const ModelsSettings: React.FC = () => {
  const t = useTranslate()
  const { models, modelsError, modelsLoading, refreshAll, settings, updateSettings } = useApp()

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
    if (!modelsError) return
    toast.error(modelsError, {
      id: 'models-status-error',
      action: {
        label: t('common.retry'),
        onClick: () => {
          refreshAll()
        },
      },
    })
  }, [modelsError, refreshAll, t])

  useEffect(() => {
    if (!testError) return
    toast.error(testError, { id: 'models-test-error' })
  }, [testError])

  return (
    <section className={s.Section}>
      <div className={s.SectionHead}>
        <h3>{t('settings.tabModels')}</h3>
        <p>{t('settings.modelsDesc')}</p>
      </div>

      <div className={s.SubSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.kokoroSettings')}</h4>
        </div>

        <span className={cx(s.Status, kokoroReady ? s.StatusReady : s.StatusMissing)}>
          {kokoroReady ? <CheckCircle2 size={12} /> : <LoaderCircle size={12} />}
          {kokoroReady ? t('settings.ready') : t('settings.missing')}
        </span>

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

      <div className={s.SubSection}>
        <div className={s.SubHead}>
          <h4>{t('models.llmTitle')}</h4>
          <p>{t('models.llmDesc')}</p>
        </div>

        <Field
          label={t('models.llmBaseUrl')}
          htmlFor="llm-base-url"
          hint={t('models.llmBaseUrlHint')}
        >
          <Input
            id="llm-base-url"
            value={settings.llmBaseUrl}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="https://api.openai.com/v1"
            onChange={(event) => updateSettings({ llmBaseUrl: event.target.value })}
          />
        </Field>

        <Field label={t('models.llmApiKey')} htmlFor="llm-api-key" hint={t('models.llmApiKeyHint')}>
          <Input
            id="llm-api-key"
            type="password"
            value={settings.llmApiKey}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="sk-..."
            onChange={(event) => updateSettings({ llmApiKey: event.target.value })}
          />
        </Field>

        <Field label={t('models.llmModel')} htmlFor="llm-model" hint={t('models.llmModelHint')}>
          <Input
            id="llm-model"
            value={settings.llmModel}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="gpt-4o-mini"
            onChange={(event) => updateSettings({ llmModel: event.target.value })}
          />
        </Field>
      </div>

      {modelsLoading && (
        <p className={s.LoadingHint}>
          <LoaderCircle size={14} className={s.Spin} />
          {t('common.loading')}
        </p>
      )}
    </section>
  )
}
