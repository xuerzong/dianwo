import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  FileText,
  LoaderCircle,
  Play,
  Scissors,
  Waypoints,
} from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, ApiError, wordsApi } from '@/api/client'
import { Button } from '@/components/base/Button'
import { Field } from '@/components/base/Field'
import { Input } from '@/components/base/Input'
import { CommandSelect } from '@/components/base/CommandSelect'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { HoverPopover } from '@/components/HoverPopover'
import { Textarea } from '@/components/base/Textarea'
import { useApp } from '@/context/AppContext'
import { useTranslate } from '@/services/i18n'
import type { Chunk, ChunkResponse, Collection, Sentence } from '@/types'
import { cx, unitKindLabel } from '@/utils'
import s from './index.module.less'

const MAX_TEXT_LENGTH = 500
const MAX_PREVIEW_UNITS = 8

const parseManualParts = (value: string): string[] =>
  value
    .split(/\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean)

const SentenceEditorPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const isEditing = id !== undefined
  const sentenceId = Number(id)
  const collectionParam = searchParams.get('collection')
  const parsedCollection = collectionParam ? Number(collectionParam) : null
  const defaultCollectionId =
    parsedCollection !== null && Number.isFinite(parsedCollection) ? parsedCollection : null

  const { models, modelsLoading, settings } = useApp()
  const stanzaReady = models?.stanza.available ?? false

  const [sentence, setSentence] = useState<Sentence | null>(null)
  const [loading, setLoading] = useState(isEditing)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [text, setText] = useState('')
  const [translation, setTranslation] = useState('')
  const [collections, setCollections] = useState<Collection[]>([])
  const [collectionId, setCollectionId] = useState('')
  const [manualMode, setManualMode] = useState(false)
  const [manualText, setManualText] = useState('')
  const [preview, setPreview] = useState<ChunkResponse | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [addedChunks, setAddedChunks] = useState<Set<string>>(new Set())
  const [loadingChunk, setLoadingChunk] = useState<string | null>(null)
  const [pendingChunk, setPendingChunk] = useState<Chunk | null>(null)
  const previewSequence = useRef(0)

  const llmConfig = useMemo(() => {
    const base_url = settings.llmBaseUrl.trim()
    const api_key = settings.llmApiKey.trim()
    const model = settings.llmModel.trim()
    return base_url && api_key && model ? { base_url, api_key, model } : null
  }, [settings.llmBaseUrl, settings.llmApiKey, settings.llmModel])

  const backTarget = sentence?.collection_id ?? defaultCollectionId
  const collectionPath = backTarget ? `/collections/${backTarget}` : '/collections'
  const goBack = useCallback(() => {
    navigate(collectionPath)
  }, [collectionPath, navigate])

  useEffect(() => {
    if (!isEditing) {
      setSentence(null)
      setLoading(false)
      setLoadError(null)
      return
    }

    if (!Number.isFinite(sentenceId)) {
      setSentence(null)
      setLoading(false)
      setLoadError(t('practice.notFound'))
      return
    }

    let cancelled = false
    setLoading(true)
    setLoadError(null)

    api
      .getSentence(sentenceId)
      .then((next) => {
        if (cancelled) return
        setSentence(next)
        setLoading(false)
      })
      .catch((error) => {
        if (cancelled) return
        setSentence(null)
        setLoadError(
          error instanceof ApiError
            ? error.message
            : t('library.loadFailed', {
                message: error instanceof Error ? error.message : t('common.unknown'),
              })
        )
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isEditing, sentenceId, t])

  useEffect(() => {
    let cancelled = false
    api
      .listCollections()
      .then((items) => {
        if (!cancelled) setCollections(items)
      })
      .catch(() => {
        if (!cancelled) setCollections([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (loading) return
    if (isEditing && !sentence) return

    const manualChunks = sentence?.chunks ?? []
    const isManualSentence =
      manualChunks.length > 0 && manualChunks.every((chunk) => chunk.role === 'manual')

    setText(sentence?.text ?? '')
    setTranslation(sentence?.translation ?? '')
    setCollectionId(
      sentence
        ? sentence.collection_id
          ? String(sentence.collection_id)
          : ''
        : defaultCollectionId
          ? String(defaultCollectionId)
          : ''
    )
    setManualMode(isManualSentence)
    setManualText(isManualSentence ? manualChunks.map((chunk) => chunk.text).join('\n') : '')
    setPreview(null)
    setPreviewError(null)
    setSaveError(null)
    setSaving(false)
    setPreviewLoading(false)
    previewSequence.current += 1
  }, [defaultCollectionId, isEditing, loading, sentence])

  useEffect(() => {
    if (loading) return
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
    const manualParts = manualMode ? parseManualParts(manualText) : null
    if (manualMode && (manualParts?.length ?? 0) === 0) {
      setPreview(null)
      setPreviewError(null)
      setPreviewLoading(false)
      return
    }
    if (!manualMode && !stanzaReady) {
      setPreview(null)
      setPreviewError(null)
      setPreviewLoading(false)
      return
    }

    setPreviewLoading(true)
    const timer = window.setTimeout(() => {
      api
        .previewChunks(trimmed, manualParts)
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
  }, [loading, manualMode, manualText, stanzaReady, t, text])

  const addChunkCard = async (chunk: Chunk) => {
    if (!sentence) return
    const text = chunk.text.trim()
    if (!text) return
    setLoadingChunk(text)
    try {
      const candidates = await wordsApi.list({ query: text })
      let word =
        candidates.find((item) => item.display.toLowerCase() === text.toLowerCase()) ?? null
      if (!word) {
        word = await wordsApi.create({
          word: text,
          kind: 'phrase',
          meaning: chunk.translation ?? null,
          collection_id: sentence.collection_id ?? defaultCollectionId,
        })
      }
      await wordsApi.addCard(word.id)
      setAddedChunks((previous) => new Set(previous).add(text))
      toast.success(t('card.addedToast'))
    } catch (error) {
      toast.error(
        t('card.addFailed', {
          message: error instanceof Error ? error.message : t('common.unknown'),
        })
      )
    } finally {
      setLoadingChunk(null)
    }
  }

  const handleSave = useCallback(
    async (startPractice: boolean) => {
      const trimmed = text.trim()
      if (!trimmed) {
        setSaveError(t('library.needText'))
        return
      }
      if (trimmed.length > MAX_TEXT_LENGTH) {
        setSaveError(t('library.sentenceTooLong'))
        return
      }
      const manualParts = manualMode ? parseManualParts(manualText) : null
      if (manualMode && (!manualParts || manualParts.length === 0)) {
        setSaveError(t('library.manualEmpty'))
        return
      }

      setSaving(true)
      setSaveError(null)

      try {
        const textChanged = Boolean(sentence) && trimmed !== sentence?.text
        const translationUntouched =
          Boolean(sentence) && translation.trim() === (sentence?.translation ?? '').trim()
        const autoTranslate = textChanged && translationUntouched && llmConfig !== null
        const payload = {
          text: trimmed,
          translation: autoTranslate ? null : translation.trim() || null,
          collection_id: collectionId ? Number(collectionId) : null,
          llm: llmConfig,
          chunks: manualParts && manualParts.length > 0 ? manualParts : null,
        }

        if (isEditing && sentence) {
          await api.updateSentence(sentence.id, payload)
          navigate(collectionPath)
          return
        }

        const created = await api.createSentence({
          ...payload,
          voice: settings.voice,
          speed: settings.speed,
        })
        navigate(startPractice ? `/practice/${created.id}` : collectionPath)
      } catch (error) {
        setSaveError(
          error instanceof ApiError
            ? error.message
            : t('library.createFailed', {
                message: error instanceof Error ? error.message : t('common.unknown'),
              })
        )
      } finally {
        setSaving(false)
      }
    },
    [
      collectionId,
      isEditing,
      llmConfig,
      manualMode,
      manualText,
      collectionPath,
      navigate,
      sentence,
      settings.speed,
      settings.voice,
      t,
      text,
      translation,
    ]
  )

  const previewUnits = preview ? preview.units.slice(0, MAX_PREVIEW_UNITS) : []
  const hiddenUnits = preview ? Math.max(0, preview.units.length - previewUnits.length) : 0

  const toggleManualMode = () => {
    if (manualMode) {
      setManualMode(false)
      setManualText('')
      return
    }
    setManualText(preview?.chunks.map((chunk) => chunk.text).join('\n') ?? '')
    setManualMode(true)
  }

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <Button variant="ghost" size="sm" onClick={goBack}>
          <ArrowLeft size={15} />
          {t('common.back')}
        </Button>
        <div>
          <h1 className={s.Title}>{isEditing ? t('library.editTitle') : t('library.newTitle')}</h1>
        </div>
      </header>

      <div className={s.Card}>
        {loading && (
          <div className={s.Loading}>
            <LoaderCircle size={22} className={s.Spin} />
            <span>{t('common.loading')}</span>
          </div>
        )}

        {!loading && loadError && (
          <div className={s.LoadError}>
            <AlertCircle size={22} />
            <p>{loadError}</p>
            <Button variant="ghost" onClick={goBack}>
              {t('common.back')}
            </Button>
          </div>
        )}

        {!loading && !loadError && (
          <>
            <div className={s.Body}>
              <Field
                label={t('library.textLabel')}
                labelExtra={`${text.length}/${MAX_TEXT_LENGTH}`}
                htmlFor="sentence-editor-text"
              >
                <Textarea
                  id="sentence-editor-text"
                  value={text}
                  autoFocus
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={t('library.textPlaceholder')}
                  onChange={(event) => {
                    setText(event.target.value)
                    if (manualMode) setManualText('')
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                      event.preventDefault()
                      handleSave(false)
                    }
                  }}
                />
              </Field>

              <Field
                label={t('library.translationLabel')}
                labelExtra={t('common.optional')}
                hint={llmConfig ? t('library.translationAutoHint') : undefined}
                htmlFor="sentence-editor-translation"
              >
                <Input
                  id="sentence-editor-translation"
                  value={translation}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={t('library.translationPlaceholder')}
                  onChange={(event) => setTranslation(event.target.value)}
                />
              </Field>

              <Field
                label={t('library.collectionLabel')}
                htmlFor="sentence-editor-collection"
                hint={t('library.collectionHint')}
              >
                <CommandSelect
                  id="sentence-editor-collection"
                  value={collectionId}
                  options={[
                    { value: '', label: t('library.collectionNone') },
                    ...collections.map((collection) => ({
                      value: String(collection.id),
                      label: (
                        <span className={s.CollectionOption}>
                          <span
                            className={s.CollectionColor}
                            style={{ backgroundColor: collection.color }}
                          />
                          <span className={s.CollectionName}>{collection.name}</span>
                        </span>
                      ),
                    })),
                  ]}
                  onValueChange={setCollectionId}
                  ariaLabel={t('library.collectionLabel')}
                />
              </Field>

              <div className={s.Preview}>
                <div className={s.PreviewHead}>
                  <span>
                    <Waypoints size={14} />
                    {t('library.previewTitle')}
                  </span>
                  <div className={s.PreviewActions}>
                    {previewLoading && <LoaderCircle size={14} className={s.Spin} />}
                    <button
                      type="button"
                      className={cx(s.ManualToggle, manualMode && s.ManualToggleActive)}
                      onClick={toggleManualMode}
                    >
                      <Scissors size={13} />
                      {t('library.manualMode')}
                    </button>
                  </div>
                </div>

                {manualMode && (
                  <div className={s.ManualEditor}>
                    <Textarea
                      value={manualText}
                      rows={3}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder={t('library.manualPlaceholder')}
                      aria-label={t('library.manualMode')}
                      onChange={(event) => setManualText(event.target.value)}
                    />
                    <p className={s.ManualHint}>{t('library.manualHint')}</p>
                  </div>
                )}

                {!text.trim() && <p className={s.PreviewEmpty}>{t('library.previewEmpty')}</p>}
                {text.trim() && !manualMode && !stanzaReady && !modelsLoading && (
                  <p className={s.PreviewEmpty}>{t('library.previewNeedModel')}</p>
                )}
                {text.trim() && (manualMode || stanzaReady) && previewLoading && !preview && (
                  <p className={s.PreviewEmpty}>{t('library.previewLoading')}</p>
                )}
                {previewError && <p className={s.PreviewError}>{previewError}</p>}

                {preview && (
                  <>
                    <div className={s.ChunkList}>
                      {preview.chunks.map((chunk) => {
                        const text = chunk.text.trim()
                        const added = addedChunks.has(text)
                        return (
                          <span key={chunk.index} className={s.ChunkPill}>
                            <span className={s.ChunkRole}>{chunk.role_label}</span>
                            {isEditing && sentence && text ? (
                              <HoverPopover
                                actionLabel={added ? t('card.added') : t('card.addToCard')}
                                done={added}
                                loading={loadingChunk === text}
                                onAction={() => setPendingChunk(chunk)}
                              >
                                <span>{chunk.text}</span>
                              </HoverPopover>
                            ) : (
                              chunk.text
                            )}
                          </span>
                        )
                      })}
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

              {saveError && (
                <div className={s.ErrorBanner}>
                  <AlertCircle size={15} />
                  <span>{saveError}</span>
                </div>
              )}
            </div>

            <footer className={s.Footer}>
              <Button variant="ghost" disabled={saving} onClick={goBack}>
                {t('common.cancel')}
              </Button>
              {isEditing ? (
                <Button
                  variant="primary"
                  disabled={saving || (!stanzaReady && !manualMode)}
                  onClick={() => handleSave(false)}
                >
                  {saving ? <LoaderCircle size={15} className={s.Spin} /> : <FileText size={15} />}
                  {saving ? t('library.saving') : t('library.saveChanges')}
                </Button>
              ) : (
                <>
                  <Button
                    variant="soft"
                    disabled={saving || (!stanzaReady && !manualMode)}
                    onClick={() => handleSave(false)}
                  >
                    {saving ? (
                      <LoaderCircle size={15} className={s.Spin} />
                    ) : (
                      <FileText size={15} />
                    )}
                    {saving ? t('library.saving') : t('library.save')}
                  </Button>
                  <Button
                    variant="primary"
                    disabled={saving || (!stanzaReady && !manualMode)}
                    onClick={() => handleSave(true)}
                  >
                    <Play size={15} />
                    {t('library.saveAndPractice')}
                    <ArrowRight size={15} />
                  </Button>
                </>
              )}
            </footer>
          </>
        )}
      </div>

      <ConfirmDialog
        open={pendingChunk !== null}
        title={t('card.confirmAddTitle')}
        description={t('card.confirmAddDesc', { text: pendingChunk?.text ?? '' })}
        confirmLabel={t('card.confirmAdd')}
        busy={loadingChunk !== null}
        onCancel={() => setPendingChunk(null)}
        onConfirm={() => {
          const run = async () => {
            if (pendingChunk) await addChunkCard(pendingChunk)
            setPendingChunk(null)
          }
          void run()
        }}
      />
    </div>
  )
}

export default SentenceEditorPage
