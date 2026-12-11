import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from 'radix-ui'
import {
  AlertCircle,
  ArrowRight,
  FileText,
  LoaderCircle,
  Play,
  Sparkles,
  Waypoints,
  X,
} from 'lucide-react'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/base/Button'
import { Field } from '@/components/base/Field'
import { Input } from '@/components/base/Input'
import { Textarea } from '@/components/base/Textarea'
import { useApp } from '@/context/AppContext'
import { useTranslate } from '@/services/i18n'
import type { ChunkResponse, Sentence } from '@/types'
import { unitKindLabel } from '@/utils'
import s from './index.module.less'

const MAX_TEXT_LENGTH = 500
const MAX_PREVIEW_UNITS = 8

interface CreateSentenceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (sentence: Sentence, startPractice: boolean) => void
}

export const CreateSentenceDialog: React.FC<CreateSentenceDialogProps> = ({
  open,
  onOpenChange,
  onCreated,
}) => {
  const t = useTranslate()
  const { models, modelsLoading, settings } = useApp()
  const stanzaReady = models?.stanza.available ?? false

  const [text, setText] = useState('')
  const [translation, setTranslation] = useState('')
  const [preview, setPreview] = useState<ChunkResponse | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const previewSequence = useRef(0)

  const llmConfig = useMemo(() => {
    const base_url = settings.llmBaseUrl.trim()
    const api_key = settings.llmApiKey.trim()
    const model = settings.llmModel.trim()
    return base_url && api_key && model ? { base_url, api_key, model } : null
  }, [settings.llmBaseUrl, settings.llmApiKey, settings.llmModel])

  useEffect(() => {
    if (!open) return
    setText('')
    setTranslation('')
    setPreview(null)
    setPreviewError(null)
    setCreateError(null)
    setCreating(false)
    setPreviewLoading(false)
    previewSequence.current += 1
  }, [open])

  useEffect(() => {
    if (!open) return
    const trimmed = text.trim()
    const sequence = ++previewSequence.current

    if (!trimmed) {
      setPreview(null)
      setPreviewError(null)
      setPreviewLoading(false)
      return
    }
    if (trimmed.length > MAX_TEXT_LENGTH) {
      setPreview(null)
      setPreviewError(t('library.sentenceTooLong'))
      setPreviewLoading(false)
      return
    }
    if (!stanzaReady) {
      setPreview(null)
      setPreviewError(null)
      setPreviewLoading(false)
      return
    }

    setPreviewLoading(true)
    const timer = window.setTimeout(() => {
      api
        .previewChunks(trimmed)
        .then((result) => {
          if (previewSequence.current !== sequence) return
          setPreview(result)
          setPreviewError(null)
        })
        .catch((error) => {
          if (previewSequence.current !== sequence) return
          setPreview(null)
          setPreviewError(
            error instanceof ApiError
              ? error.message
              : t('library.previewError', {
                  message: error instanceof Error ? error.message : t('common.unknown'),
                })
          )
        })
        .finally(() => {
          if (previewSequence.current === sequence) setPreviewLoading(false)
        })
    }, 420)

    return () => window.clearTimeout(timer)
  }, [open, stanzaReady, t, text])

  const handleCreate = useCallback(
    async (startPractice: boolean) => {
      const trimmed = text.trim()
      if (!trimmed) {
        setCreateError(t('library.needText'))
        return
      }
      if (trimmed.length > MAX_TEXT_LENGTH) {
        setCreateError(t('library.sentenceTooLong'))
        return
      }
      setCreating(true)
      setCreateError(null)
      try {
        const created = await api.createSentence({
          text: trimmed,
          translation: translation.trim() || null,
          voice: settings.voice,
          speed: settings.speed,
          llm: llmConfig,
        })
        onCreated(created, startPractice)
        onOpenChange(false)
      } catch (error) {
        setCreateError(
          error instanceof ApiError
            ? error.message
            : t('library.createFailed', {
                message: error instanceof Error ? error.message : t('common.unknown'),
              })
        )
      } finally {
        setCreating(false)
      }
    },
    [llmConfig, onCreated, onOpenChange, settings.speed, settings.voice, t, text, translation]
  )

  const previewUnits = preview ? preview.units.slice(0, MAX_PREVIEW_UNITS) : []
  const hiddenUnits = preview ? Math.max(0, preview.units.length - previewUnits.length) : 0

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Overlay} />
        <Dialog.Content className={s.Dialog}>
          <Dialog.Description className="sr-only">{t('library.createDesc')}</Dialog.Description>

          <header className={s.Header}>
            <div>
              <Dialog.Title className={s.Title}>
                <Sparkles size={18} />
                {t('library.newTitle')}
              </Dialog.Title>
              <p className={s.Subtitle}>{t('library.createDesc')}</p>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" icon size="sm" aria-label={t('common.close')}>
                <X size={16} />
              </Button>
            </Dialog.Close>
          </header>

          <div className={s.Body}>
            <Field
              label={t('library.textLabel')}
              labelExtra={`${text.length}/${MAX_TEXT_LENGTH}`}
              htmlFor="create-sentence-text"
            >
              <Textarea
                id="create-sentence-text"
                value={text}
                autoFocus
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={t('library.textPlaceholder')}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault()
                    handleCreate(false)
                  }
                }}
              />
            </Field>

            <Field
              label={t('library.translationLabel')}
              labelExtra={t('common.optional')}
              hint={llmConfig ? t('library.translationAutoHint') : undefined}
              htmlFor="create-sentence-translation"
            >
              <Input
                id="create-sentence-translation"
                value={translation}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={t('library.translationPlaceholder')}
                onChange={(event) => setTranslation(event.target.value)}
              />
            </Field>

            <div className={s.Preview}>
              <div className={s.PreviewHead}>
                <span>
                  <Waypoints size={14} />
                  {t('library.previewTitle')}
                </span>
                {previewLoading && <LoaderCircle size={14} className={s.Spin} />}
              </div>

              {!text.trim() && <p className={s.PreviewEmpty}>{t('library.previewEmpty')}</p>}
              {text.trim() && !stanzaReady && !modelsLoading && (
                <p className={s.PreviewEmpty}>{t('library.previewNeedModel')}</p>
              )}
              {text.trim() && stanzaReady && previewLoading && !preview && (
                <p className={s.PreviewEmpty}>{t('library.previewLoading')}</p>
              )}
              {previewError && <p className={s.PreviewError}>{previewError}</p>}

              {preview && (
                <>
                  <div className={s.ChunkList}>
                    {preview.chunks.map((chunk) => (
                      <span key={chunk.index} className={s.ChunkPill}>
                        <span className={s.ChunkRole}>{chunk.role_label}</span>
                        {chunk.text}
                      </span>
                    ))}
                  </div>
                  <div className={s.UnitHead}>
                    <span>{t('library.unitPreview')}</span>
                    <span>{t('library.steps', { count: preview.units.length })}</span>
                  </div>
                  <ol className={s.UnitList}>
                    {previewUnits.map((unit) => (
                      <li key={unit.index} className={s.UnitItem}>
                        <span className={s.UnitIndex}>{unit.index + 1}</span>
                        <span className={s.UnitKind}>{unitKindLabel(unit.kind)}</span>
                        <span className={s.UnitText}>{unit.text}</span>
                      </li>
                    ))}
                  </ol>
                  {hiddenUnits > 0 && (
                    <p className={s.PreviewEmpty}>
                      {t('library.unitsMore', { count: hiddenUnits })}
                    </p>
                  )}
                </>
              )}
            </div>

            {createError && (
              <div className={s.ErrorBanner}>
                <AlertCircle size={15} />
                <span>{createError}</span>
              </div>
            )}
          </div>

          <footer className={s.Footer}>
            <Dialog.Close asChild>
              <Button variant="ghost" disabled={creating}>
                {t('common.cancel')}
              </Button>
            </Dialog.Close>
            <Button
              variant="soft"
              disabled={creating || !stanzaReady}
              onClick={() => handleCreate(false)}
            >
              {creating ? <LoaderCircle size={15} className={s.Spin} /> : <FileText size={15} />}
              {creating ? t('library.saving') : t('library.save')}
            </Button>
            <Button
              variant="primary"
              disabled={creating || !stanzaReady}
              onClick={() => handleCreate(true)}
            >
              <Play size={15} />
              {t('library.saveAndPractice')}
              <ArrowRight size={15} />
            </Button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
