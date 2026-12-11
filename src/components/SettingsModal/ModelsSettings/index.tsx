import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  CheckCircle2,
  DownloadCloud,
  Gauge,
  LoaderCircle,
  RotateCw,
  Trash2,
  Volume2,
  Waypoints,
} from 'lucide-react'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/base/Button'
import { Field } from '@/components/base/Field'
import { Input } from '@/components/base/Input'
import { Select } from '@/components/base/Select'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useApp } from '@/context/AppContext'
import { usePronunciation } from '@/hooks/usePronunciation'
import { useTranslate, voiceLabel } from '@/services/i18n'
import type { DownloadStatus } from '@/types'
import { cx, formatBytes, formatPercent } from '@/utils'
import s from './index.module.less'

type Precision = 'int8' | 'full' | 'fp16'

export const ModelsSettings: React.FC = () => {
  const t = useTranslate()
  const { models, modelsError, modelsLoading, refreshAll, settings, updateSettings, voices } =
    useApp()

  const [precision, setPrecision] = useState<Precision>('int8')
  const [mirror, setMirror] = useState(false)
  const [downloadStatus, setDownloadStatus] = useState<DownloadStatus | null>(null)
  const [starting, setStarting] = useState<'kokoro' | 'stanza' | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<'stanza' | 'kokoro' | null>(null)
  const [deleting, setDeleting] = useState<'stanza' | 'kokoro' | null>(null)

  const {
    play,
    loading: testing,
    error: testError,
  } = usePronunciation({
    voice: settings.voice,
    speed: settings.speed,
  })

  const stanzaReady = models?.stanza.available ?? false
  const kokoroReady = models?.kokoro.available ?? false
  const running = downloadStatus?.status === 'running'
  const runningKind = running ? downloadStatus?.kind : null

  useEffect(() => {
    if (models?.kokoro.precision) {
      const value = models.kokoro.precision
      if (value === 'int8' || value === 'full' || value === 'fp16') {
        setPrecision(value)
      }
    }
  }, [models?.kokoro.precision])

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

  const showDownloadProgress = useCallback(
    (status: DownloadStatus) => {
      const percent = status.percent
      const modelTitle =
        status.kind === 'stanza' ? t('models.stanzaTitle') : t('models.kokoroTitle')

      toast.loading(modelTitle, {
        id: 'models-download-progress',
        duration: Infinity,
        description: (
          <div className={s.ToastProgress}>
            <div
              className={s.ToastProgressBar}
              data-indeterminate={percent === null || percent === undefined ? true : undefined}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent ?? undefined}
            >
              <span className={s.ToastProgressFill} style={{ width: `${percent ?? 35}%` }} />
            </div>
            <div className={s.ToastProgressText}>
              <span>
                {percent !== null && percent !== undefined
                  ? formatPercent(percent / 100)
                  : t('models.running')}
              </span>
              <span>
                {status.total
                  ? t('models.downloadProgress', {
                      downloaded: formatBytes(status.downloaded),
                      total: formatBytes(status.total),
                    })
                  : status.downloaded > 0
                    ? t('models.downloadUnknown', {
                        downloaded: formatBytes(status.downloaded),
                      })
                    : t('models.preparing')}
              </span>
            </div>
          </div>
        ),
      })
    },
    [t]
  )

  useEffect(() => {
    api
      .downloadStatus()
      .then((status) => {
        if (status.status === 'running') {
          setDownloadStatus(status)
          showDownloadProgress(status)
          return
        }
        if (status.status === 'done' || status.status === 'error') {
          refreshAll()
        }
      })
      .catch(() => {
        // Status failures are non-fatal; the buttons still work.
      })
  }, [refreshAll, showDownloadProgress])

  useEffect(() => {
    return () => {
      toast.dismiss('models-download-progress')
    }
  }, [])

  const handleDownloadFinished = useCallback(
    (status: DownloadStatus) => {
      toast.dismiss('models-download-progress')

      if (status.status === 'done') {
        toast.success(t('models.downloadDone'), {
          id: 'models-download-result',
          description: status.kind === 'stanza' ? t('models.stanzaTitle') : t('models.kokoroTitle'),
        })
      } else if (status.status === 'error') {
        toast.error(t('models.downloadFailed', { message: status.error ?? '' }), {
          id: 'models-download-result',
        })
      }
    },
    [t]
  )

  useEffect(() => {
    if (downloadStatus?.status !== 'running') return
    const timer = window.setInterval(() => {
      api
        .downloadStatus()
        .then((next) => {
          if (next.status === 'running') {
            setDownloadStatus(next)
            showDownloadProgress(next)
            return
          }
          setDownloadStatus(null)
          handleDownloadFinished(next)
          refreshAll()
        })
        .catch((error) => {
          toast.error(
            error instanceof ApiError
              ? error.message
              : t('models.loadFailed', {
                  message: error instanceof Error ? error.message : t('common.unknown'),
                }),
            { id: 'models-download-error' }
          )
        })
    }, 700)
    return () => window.clearInterval(timer)
  }, [downloadStatus?.status, handleDownloadFinished, refreshAll, showDownloadProgress, t])

  const startDownload = useCallback(
    async (kind: 'kokoro' | 'stanza') => {
      setStarting(kind)
      try {
        const job = await api.startDownload({
          kind,
          precision: kind === 'kokoro' ? precision : undefined,
          mirror: kind === 'stanza' ? mirror : undefined,
        })
        if (job.status === 'running') {
          setDownloadStatus(job)
          showDownloadProgress(job)
        } else {
          handleDownloadFinished(job)
          refreshAll()
        }
      } catch (error) {
        toast.error(
          error instanceof ApiError
            ? error.message
            : t('models.startFailed', {
                message: error instanceof Error ? error.message : t('common.unknown'),
              }),
          { id: 'models-download-error' }
        )
      } finally {
        setStarting(null)
      }
    },
    [handleDownloadFinished, mirror, precision, refreshAll, showDownloadProgress, t]
  )

  const handleDeleteModel = useCallback(async () => {
    if (!deleteTarget) return

    const kind = deleteTarget
    setDeleting(kind)

    try {
      await api.deleteModel(kind)
      setDeleteTarget(null)
      toast.success(t('models.deleted'), {
        description: kind === 'stanza' ? t('models.stanzaTitle') : t('models.kokoroTitle'),
      })
      await refreshAll()
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : t('models.deleteFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            }),
        { id: 'models-delete-error' }
      )
    } finally {
      setDeleting(null)
    }
  }, [deleteTarget, refreshAll, t])

  const voiceGroups = useMemo(() => {
    const all = voices?.voices ?? models?.kokoro.voices ?? []
    const groups = [
      { label: t('models.voiceGroupAmericanFemale'), prefix: 'af_' },
      { label: t('models.voiceGroupAmericanMale'), prefix: 'am_' },
      { label: t('models.voiceGroupBritishFemale'), prefix: 'bf_' },
      { label: t('models.voiceGroupBritishMale'), prefix: 'bm_' },
    ]
    const prefixes = new Set(groups.map((group) => group.prefix))
    return [
      ...groups.map((group) => ({
        label: group.label,
        voices: all.filter((voice) => voice.startsWith(group.prefix)),
      })),
      {
        label: t('models.voiceGroupOther'),
        voices: all.filter(
          (voice) => !Array.from(prefixes).some((prefix) => voice.startsWith(prefix))
        ),
      },
    ].filter((group) => group.voices.length > 0)
  }, [models?.kokoro.voices, t, voices?.voices])

  const defaultVoice = voices?.default_voice ?? models?.kokoro.default_voice ?? 'af_heart'

  return (
    <section className={s.Section}>
      <div className={s.SectionHead}>
        <h3>{t('settings.tabModels')}</h3>
        <p>{t('settings.modelsDesc')}</p>
      </div>

      <article className={s.ModelCard}>
        <div className={s.ModelHead}>
          <span className={s.ModelIcon}>
            <Waypoints size={18} />
          </span>
          <div className={s.ModelTitle}>
            <h4>{t('models.stanzaTitle')}</h4>
            <p>{t('settings.stanzaHint')}</p>
          </div>
          <span className={cx(s.Status, stanzaReady ? s.StatusReady : s.StatusMissing)}>
            {stanzaReady ? <CheckCircle2 size={12} /> : <DownloadCloud size={12} />}
            {stanzaReady ? t('settings.ready') : t('settings.missing')}
          </span>
        </div>

        <label className={s.CheckRow}>
          <input
            type="checkbox"
            checked={mirror}
            onChange={(event) => setMirror(event.target.checked)}
          />
          <span>
            <strong>{t('models.mirror')}</strong>
            <small>{t('models.mirrorHint')}</small>
          </span>
        </label>

        <div className={s.ModelActions}>
          <Button
            variant="primary"
            disabled={running || starting !== null}
            onClick={() => startDownload('stanza')}
          >
            {runningKind === 'stanza' || starting === 'stanza' ? (
              <LoaderCircle size={15} className={s.Spin} />
            ) : stanzaReady ? (
              <RotateCw size={15} />
            ) : (
              <DownloadCloud size={15} />
            )}
            {runningKind === 'stanza'
              ? t('models.downloading')
              : stanzaReady
                ? t('models.redownload')
                : t('models.stanzaDownload')}
          </Button>
          {stanzaReady && (
            <Button
              variant="ghost"
              size="sm"
              className={s.DeleteButton}
              disabled={running || starting !== null || deleting !== null}
              onClick={() => setDeleteTarget('stanza')}
            >
              {deleting === 'stanza' ? (
                <LoaderCircle size={15} className={s.Spin} />
              ) : (
                <Trash2 size={15} />
              )}
              {t('models.delete')}
            </Button>
          )}
        </div>
      </article>

      <article className={s.ModelCard}>
        <div className={s.ModelHead}>
          <span className={cx(s.ModelIcon, s.ModelIconAudio)}>
            <Volume2 size={18} />
          </span>
          <div className={s.ModelTitle}>
            <h4>{t('models.kokoroTitle')}</h4>
            <p>{t('settings.kokoroHint')}</p>
          </div>
          <span className={cx(s.Status, kokoroReady ? s.StatusReady : s.StatusMissing)}>
            {kokoroReady ? <CheckCircle2 size={12} /> : <DownloadCloud size={12} />}
            {kokoroReady ? t('settings.ready') : t('settings.missing')}
          </span>
        </div>

        <div className={s.MetaRow}>
          <span>{t('settings.modelSize')}</span>
          <strong>
            {running && runningKind === 'kokoro'
              ? t('models.downloading')
              : `${formatBytes(models?.kokoro.model_size)} · ${formatBytes(models?.kokoro.voices_size)}`}
          </strong>
        </div>
        <div className={s.MetaRow}>
          <span>{t('models.voices')}</span>
          <strong>
            {models?.kokoro.voices.length
              ? t('models.voicesCount', {
                  count: models.kokoro.voices.length,
                })
              : t('models.noVoices')}
          </strong>
        </div>

        <Field
          label={t('models.precision')}
          hint={t('models.currentPrecision', {
            precision: models?.kokoro.precision ?? '—',
          })}
          htmlFor="precision-select"
        >
          <Select
            id="precision-select"
            value={precision}
            disabled={running}
            onChange={(event) => setPrecision(event.target.value as Precision)}
          >
            <option value="int8">{t('models.precisionInt8')}</option>
            <option value="full">{t('models.precisionFull')}</option>
            <option value="fp16">{t('models.precisionFp16')}</option>
          </Select>
        </Field>

        <div className={s.ModelActions}>
          <Button
            variant="primary"
            disabled={running || starting !== null}
            onClick={() => startDownload('kokoro')}
          >
            {runningKind === 'kokoro' || starting === 'kokoro' ? (
              <LoaderCircle size={15} className={s.Spin} />
            ) : kokoroReady ? (
              <RotateCw size={15} />
            ) : (
              <DownloadCloud size={15} />
            )}
            {runningKind === 'kokoro'
              ? t('models.downloading')
              : kokoroReady
                ? t('models.redownload')
                : t('models.kokoroDownload')}
          </Button>
          {kokoroReady && (
            <Button
              variant="ghost"
              size="sm"
              className={s.DeleteButton}
              disabled={running || starting !== null || deleting !== null}
              onClick={() => setDeleteTarget('kokoro')}
            >
              {deleting === 'kokoro' ? (
                <LoaderCircle size={15} className={s.Spin} />
              ) : (
                <Trash2 size={15} />
              )}
              {t('models.delete')}
            </Button>
          )}
        </div>
      </article>

      <div className={s.SubSection}>
        <div className={s.SubHead}>
          <h4>{t('settings.kokoroSettings')}</h4>
          <p>{t('models.voiceDesc')}</p>
        </div>

        <Field label={t('models.voiceTitle')} htmlFor="voice-select">
          <Select
            id="voice-select"
            value={settings.voice}
            onChange={(event) => updateSettings({ voice: event.target.value })}
          >
            {voiceGroups.length === 0 && (
              <option value={settings.voice}>{voiceLabel(settings.voice)}</option>
            )}
            {voiceGroups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.voices.map((voice) => (
                  <option key={voice} value={voice}>
                    {voiceLabel(voice)}
                    {voice === defaultVoice ? ` · ${t('models.voiceDefault')}` : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>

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

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('models.deleteTitle')}
        description={t('models.deleteConfirm', {
          name: deleteTarget === 'stanza' ? t('models.stanzaTitle') : t('models.kokoroTitle'),
        })}
        confirmLabel={t('common.delete')}
        danger
        busy={deleting !== null}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteModel}
      />
    </section>
  )
}
