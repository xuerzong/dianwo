import type React from 'react'
import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import copy from 'copy-to-clipboard'
import { CheckCircle2, Copy, Download, Languages, Volume2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Field, Input, PasswordInput, Spinner } from '@dianwo.co/ui'
import { api } from '@/api/client'
import { useApp } from '@/context/AppContext'
import { useTranslate } from '@/services/i18n'
import { appendIosNetworkHint, formatBytes, isMobile, isTauri } from '@/utils'
import s from './index.module.less'

type ModelKind = 'spacy' | 'kokoro'

export const ModelsSettings: React.FC = () => {
  const t = useTranslate()
  const { models, modelsError, modelsLoading, refreshAll, settings, updateSettings } = useApp()
  const queryClient = useQueryClient()
  const native = isTauri()
  const mobile = isMobile()
  const showMcp = native && !mobile
  const spacyReady = models?.spacy.available ?? false
  const kokoroReady =
    (models?.kokoro.available ?? false) && (!mobile || models?.kokoro.precision === 'int8')
  const mcpConfigQuery = useQuery({
    queryKey: ['mcp-config'],
    queryFn: () => api.mcpConfig(),
    enabled: showMcp,
    retry: false,
    staleTime: Infinity,
  })
  const downloadStatusQuery = useQuery({
    queryKey: ['model-download-status'],
    queryFn: () => api.downloadStatus(),
    enabled: native,
    retry: false,
    staleTime: 0,
    refetchInterval: (query) => {
      return query.state.data?.status === 'running' ? 500 : false
    },
  })
  const startDownloadMutation = useMutation({
    mutationFn: (kind: ModelKind) => {
      return api.startDownload({
        kind,
        ...(kind === 'spacy' ? {} : { precision: mobile ? 'int8' : 'fp16' }),
      })
    },
    onSuccess: (status) => {
      queryClient.setQueryData(['model-download-status'], status)
      queryClient.invalidateQueries({ queryKey: ['model-download-status'] })
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('error.modelDownload'), {
        id: 'model-download-error',
      })
    },
  })
  const cancelDownloadMutation = useMutation({
    mutationFn: () => api.cancelDownload(),
    onSuccess: (status) => {
      queryClient.setQueryData(['model-download-status'], status)
      queryClient.invalidateQueries({ queryKey: ['model-download-status'] })
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('error.modelDownload'), {
        id: 'model-download-cancel-error',
      })
    },
  })

  const downloadStatus = downloadStatusQuery.data ?? null
  const downloading = downloadStatus?.status === 'running' || startDownloadMutation.isPending
  const previousStatusRef = useRef(downloadStatus?.status)

  useEffect(() => {
    const previous = previousStatusRef.current
    const status = downloadStatus?.status
    previousStatusRef.current = status
    if (
      status === 'done' ||
      (previous === 'running' && (status === 'idle' || status === 'error'))
    ) {
      refreshAll()
    }
  }, [downloadStatus?.status, refreshAll])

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

  const startDownload = (kind: ModelKind) => {
    if (downloading) {
      return
    }
    startDownloadMutation.mutate(kind)
  }

  const isKindDownloading = (kind: ModelKind) => {
    if (startDownloadMutation.isPending && startDownloadMutation.variables === kind) {
      return true
    }
    return downloadStatus?.status === 'running' && downloadStatus.kind === kind
  }

  const renderDownloadProgress = (kind: ModelKind) => {
    if (downloadStatus?.status !== 'running' || downloadStatus.kind !== kind) {
      return null
    }
    const percent = downloadStatus.percent
    return (
      <div className={s.ModelProgress}>
        <div
          className={s.ToastProgressBar}
          data-indeterminate={percent === null ? 'true' : undefined}
        >
          <span className={s.ToastProgressFill} style={{ width: `${percent ?? 0}%` }} />
        </div>
        <div className={s.ModelProgressMeta}>
          <span className={s.ModelProgressStage}>
            {downloadStatus.stage || t('models.downloading')}
          </span>
          <span>
            {percent !== null ? `${Math.round(percent)}%` : formatBytes(downloadStatus.downloaded)}
          </span>
          <Button
            type="button"
            variant="danger"
            size="xs"
            loading={cancelDownloadMutation.isPending}
            onClick={() => cancelDownloadMutation.mutate()}
          >
            {t('models.cancel')}
          </Button>
        </div>
      </div>
    )
  }

  const renderDownloadError = (kind: ModelKind) => {
    if (downloadStatus?.status !== 'error' || downloadStatus.kind !== kind) {
      return null
    }
    return (
      <p className={s.DownloadError}>
        {t('models.downloadFailed', {
          message: appendIosNetworkHint(downloadStatus.error ?? t('common.unknown')),
        })}
      </p>
    )
  }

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

  const spacyDownloading = isKindDownloading('spacy')
  const kokoroDownloading = isKindDownloading('kokoro')

  return (
    <section className={s.Section}>
      <div className={s.SectionHead}>
        <h3>{t('settings.tabModels')}</h3>
        <p>{t('settings.modelsDesc')}</p>
      </div>

      {native && (
        <div className={s.SubSection}>
          <div className={s.SubHead}>
            <h4>{t('models.localTitle')}</h4>
            <p>{t('models.localDesc')}</p>
          </div>

          <div className={s.ModelCard}>
            <div className={s.ModelHead}>
              <span className={s.ModelIcon}>
                <Languages />
              </span>
              <div className={s.ModelTitle}>
                <h4>{t('models.spacyTitle')}</h4>
                <p>{t('models.spacyDesc')}</p>
              </div>
              {spacyReady ? (
                <p className={s.ModelReady}>
                  <CheckCircle2 />
                  {t('models.statusInstalled')}
                </p>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="xs"
                  className={s.ModelDownload}
                  loading={spacyDownloading}
                  disabled={downloading}
                  onClick={() => startDownload('spacy')}
                >
                  {!spacyDownloading && <Download />}
                  {t('models.install')}
                </Button>
              )}
            </div>
            {renderDownloadProgress('spacy')}
            {renderDownloadError('spacy')}
          </div>

          <div className={s.ModelCard}>
            <div className={s.ModelHead}>
              <span className={`${s.ModelIcon} ${s.ModelIconAudio}`}>
                <Volume2 />
              </span>
              <div className={s.ModelTitle}>
                <h4>{t('models.kokoroTitle')}</h4>
                <p>{t('models.kokoroDesc')}</p>
              </div>
              {kokoroReady ? (
                <p className={s.ModelReady}>
                  <CheckCircle2 />
                  {t('models.statusInstalled')}
                </p>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="xs"
                  className={s.ModelDownload}
                  loading={kokoroDownloading}
                  disabled={downloading}
                  onClick={() => startDownload('kokoro')}
                >
                  {!kokoroDownloading && <Download />}
                  {t('models.install')}
                </Button>
              )}
            </div>
            {renderDownloadProgress('kokoro')}
            {renderDownloadError('kokoro')}
          </div>
        </div>
      )}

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
