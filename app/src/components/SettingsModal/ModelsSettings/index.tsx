import type React from 'react'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { LoaderCircle } from 'lucide-react'
import { Field, Input, PasswordInput } from '@dianwo.co/ui'
import { useApp } from '@/context/AppContext'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

export const ModelsSettings: React.FC = () => {
  const t = useTranslate()
  const { modelsError, modelsLoading, refreshAll, settings, updateSettings } = useApp()

  useEffect(() => {
    if (!modelsError) {
      return
    }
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

  return (
    <section className={s.Section}>
      <div className={s.SectionHead}>
        <h3>{t('settings.tabModels')}</h3>
        <p>{t('settings.modelsDesc')}</p>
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
          <PasswordInput
            id="llm-api-key"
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
          <LoaderCircle className={s.Spin} />
          {t('common.loading')}
        </p>
      )}
    </section>
  )
}
