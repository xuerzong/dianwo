import type React from 'react'
import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import copy from 'copy-to-clipboard'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Field, Input, PasswordInput, Spinner } from '@dianwo.co/ui'
import { api } from '@/api/client'
import { useApp } from '@/context/AppContext'
import { useTranslate } from '@/services/i18n'
import { isMobile, isTauri } from '@/utils'
import s from './index.module.less'

export const ModelsSettings: React.FC = () => {
  const t = useTranslate()
  const { modelsError, modelsLoading, refreshAll, settings, updateSettings } = useApp()
  const showMcp = isTauri() && !isMobile()
  const mcpConfigQuery = useQuery({
    queryKey: ['mcp-config'],
    queryFn: () => api.mcpConfig(),
    enabled: showMcp,
    retry: false,
    staleTime: Infinity,
  })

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

  const mcpConfig = mcpConfigQuery.data
    ? JSON.stringify(
        {
          mcpServers: {
            dianwo: {
              command: mcpConfigQuery.data.command,
              args: mcpConfigQuery.data.args,
            },
          },
        },
        null,
        2
      )
    : ''

  const handleCopyMcpConfig = async () => {
    if (!mcpConfig) {
      return
    }
    try {
      const copied = await copy(mcpConfig)
      if (copied) {
        toast.success(t('models.mcpCopied'))
      } else {
        toast.error(t('models.mcpCopyFailed'))
      }
    } catch {
      toast.error(t('models.mcpCopyFailed'))
    }
  }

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

      {showMcp && (
        <div className={s.SubSection}>
          <div className={s.SubHead}>
            <h4>{t('models.mcpTitle')}</h4>
            <p>{t('models.mcpDesc')}</p>
          </div>

          {mcpConfig ? (
            <div className={s.McpField}>
              <span className={s.McpLabel}>{t('models.mcpConfig')}</span>
              <div className={s.McpCodeBox}>
                <code className={s.McpCode}>{mcpConfig}</code>
                <button
                  type="button"
                  className={s.McpCopyButton}
                  title={t('models.mcpCopy')}
                  aria-label={t('models.mcpCopy')}
                  onClick={() => handleCopyMcpConfig()}
                >
                  <Copy />
                </button>
              </div>
            </div>
          ) : (
            <p className={s.LoadingHint}>
              {mcpConfigQuery.isError ? (
                t('models.mcpUnavailable')
              ) : (
                <>
                  <Spinner className={s.Spin} />
                  {t('models.mcpLoading')}
                </>
              )}
            </p>
          )}
        </div>
      )}

      {modelsLoading && (
        <p className={s.LoadingHint}>
          <Spinner className={s.Spin} />
          {t('common.loading')}
        </p>
      )}
    </section>
  )
}
