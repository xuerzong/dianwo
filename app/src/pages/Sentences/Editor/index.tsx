import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useDebounce } from 'ahooks'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowLeft,
  FileText,
  LoaderCircle,
  Scissors,
  Sparkles,
  Waypoints,
} from 'lucide-react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, ApiError, wordsApi } from '@/api/client'
import { Button, Field, Input, CommandSelect, Textarea } from '@dianwo/ui'
import { HoverPopover } from '@/components/HoverPopover'
import { LabeledPill } from '@/components/LabeledPill'
import { useGoBack } from '@/hooks/useGoBack'
import { usePlayText } from '@/hooks/usePlayText'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { textHash } from '@/lib/textHash'
import { useTranslate } from '@/services/i18n'
import { translateChineseToEnglish, translateSentence } from '@/services/llm'
import type { Chunk, CreateSentencePayload, Sentence, Word } from '@/types'
import { cx, unitKindLabel } from '@/utils'
import s from './index.module.less'

const MAX_TEXT_LENGTH = 500
const MAX_TRANSLATION_LENGTH = 1000
const MAX_PREVIEW_UNITS = 8

type TranslationDirection = 'en_zh' | 'zh_en'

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
  const location = useLocation()
  const draft = useRef(
    location.state as {
      text?: string
      translation?: string
      collectionId?: number | null
      manual?: boolean
      addToCard?: boolean
      skipLlm?: boolean
      direction?: TranslationDirection
    } | null
  ).current
  const isEditing = id !== undefined
  const sentenceId = Number(id)
  const collectionParam = searchParams.get('collection')
  const parsedCollection = collectionParam ? Number(collectionParam) : null
  const defaultCollectionId =
    parsedCollection !== null && Number.isFinite(parsedCollection) ? parsedCollection : null

  const { models, modelsLoading, settings } = useApp()
  const { openSettings } = useSettingsModal()
  const spacyReady = models?.spacy.available ?? false
  const {
    play,
    loading: audioLoading,
    ttsReady,
  } = usePlayText()

  const queryClient = useQueryClient()
  const [direction, setDirection] = useState<TranslationDirection>(
    isEditing ? 'en_zh' : (draft?.direction ?? 'en_zh')
  )
  const [text, setText] = useState(draft?.text ?? '')
  const [translation, setTranslation] = useState(draft?.translation ?? '')
  const [collectionId, setCollectionId] = useState('')
  const [manualMode, setManualMode] = useState(Boolean(draft?.manual))
  const [manualText, setManualText] = useState(draft?.manual ? (draft?.text ?? '') : '')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [translateError, setTranslateError] = useState<string | null>(null)
  const [translatedChunks, setTranslatedChunks] = useState<Array<string | null> | null>(null)
  const isZhEn = !isEditing && direction === 'zh_en'

  const sentenceQuery = useQuery({
    queryKey: ['sentence', sentenceId],
    queryFn: () => api.getSentence(sentenceId),
    enabled: isEditing && Number.isFinite(sentenceId),
    retry: false,
  })
  const collectionsQuery = useQuery({
    queryKey: ['collections'],
    queryFn: () => api.listCollections(),
  })
  const wordsQuery = useQuery({
    queryKey: ['words'],
    queryFn: () => wordsApi.list(),
  })
  const sentencesQuery = useQuery({
    queryKey: ['sentences'],
    queryFn: () => api.listSentences(),
  })
  const sentence = sentenceQuery.data ?? null
  const loading = isEditing && sentenceQuery.isLoading
  let loadError: string | null = null
  if (isEditing) {
    if (!Number.isFinite(sentenceId)) {
      loadError = t('practice.notFound')
    } else if (sentenceQuery.isError) {
      if (sentenceQuery.error instanceof ApiError) {
        loadError = sentenceQuery.error.message
      } else {
        const message =
          sentenceQuery.error instanceof Error
            ? sentenceQuery.error.message
            : t('common.unknown')
        loadError = t('library.loadFailed', { message })
      }
    }
  }
  const collections = collectionsQuery.data ?? []
  const wordIndex = useMemo(
    () =>
      new Map<string, Word>(
        (wordsQuery.data ?? []).map((item) => [item.text_hash ?? textHash(item.display), item])
      ),
    [wordsQuery.data]
  )
  const sentenceIndex = useMemo(
    () =>
      new Map<string, Sentence>(
        (sentencesQuery.data ?? []).map((item) => [item.text_hash ?? textHash(item.text), item])
      ),
    [sentencesQuery.data]
  )

  const llmConfig = useMemo(() => {
    const base_url = settings.llmBaseUrl.trim()
    const api_key = settings.llmApiKey.trim()
    const model = settings.llmModel.trim()
    return base_url && api_key && model ? { base_url, api_key, model } : null
  }, [settings.llmBaseUrl, settings.llmApiKey, settings.llmModel])

  const backTarget = sentence?.collection_id ?? defaultCollectionId
  const collectionPath = backTarget ? `/collections/${backTarget}` : '/collections'
  const detailPath = isEditing && sentence ? `/sentences/${sentence.id}` : collectionPath
  const goBack = useGoBack(detailPath)

  useEffect(() => {
    if (loading) {
      return
    }
    if (isEditing && !sentence) {
      return
    }

    const manualChunks = sentence?.chunks ?? []
    const isManualSentence =
      manualChunks.length > 0 && manualChunks.every((chunk) => chunk.role === 'manual')

    const draftCollectionId = !isEditing ? draft?.collectionId : null
    setText(sentence?.text ?? draft?.text ?? '')
    setTranslation(sentence?.translation ?? draft?.translation ?? '')
    let nextCollectionId = ''
    if (sentence) {
      if (sentence.collection_id) {
        nextCollectionId = String(sentence.collection_id)
      }
    } else if (draftCollectionId) {
      nextCollectionId = String(draftCollectionId)
    } else if (defaultCollectionId) {
      nextCollectionId = String(defaultCollectionId)
    }
    setCollectionId(nextCollectionId)
    setManualMode(sentence ? isManualSentence : Boolean(draft?.manual))
    let nextManualText = ''
    if (sentence) {
      if (isManualSentence) {
        nextManualText = manualChunks.map((chunk) => chunk.text).join('\n')
      }
    } else if (draft?.manual) {
      nextManualText = draft.text ?? ''
    }
    setManualText(nextManualText)
    setDirection(isEditing ? 'en_zh' : (draft?.direction ?? 'en_zh'))
    setSaveError(null)
  }, [defaultCollectionId, draft, isEditing, loading, sentence])

  const debouncedText = useDebounce(text, { wait: 420 })
  const debouncedManualText = useDebounce(manualText, { wait: 420 })
  const previewText = debouncedText.trim()
  const manualParts = useMemo(
    () => (manualMode ? parseManualParts(manualText) : null),
    [manualMode, manualText]
  )
  const previewParts = useMemo(
    () => (manualMode ? parseManualParts(debouncedManualText) : null),
    [debouncedManualText, manualMode]
  )
  const previewEnabled =
    !loading &&
    Boolean(previewText) &&
    previewText.length <= MAX_TEXT_LENGTH &&
    (!manualMode || (previewParts?.length ?? 0) > 0) &&
    (manualMode || spacyReady)
  const previewQuery = useQuery({
    queryKey: ['chunk-preview', previewText, manualMode, manualMode ? previewParts : null],
    queryFn: () => api.previewChunks(previewText, previewParts),
    enabled: previewEnabled,
    retry: false,
  })
  const preview = previewQuery.data ?? null
  const previewLoading = previewQuery.isFetching
  let previewError: string | null = null
  if (!previewText) {
    previewError = null
  } else if (previewText.length > MAX_TEXT_LENGTH) {
    previewError = t('library.sentenceTooLong')
  } else if (manualMode && (previewParts?.length ?? 0) === 0) {
    previewError = null
  } else if (!manualMode && !spacyReady) {
    previewError = null
  } else if (previewQuery.isError) {
    if (previewQuery.error instanceof ApiError) {
      previewError = previewQuery.error.message
    } else {
      const message =
        previewQuery.error instanceof Error
          ? previewQuery.error.message
          : t('common.unknown')
      previewError = t('library.previewError', { message })
    }
  }

  const openChunkDraft = (chunk: Chunk) => {
    if (!sentence) {
      return
    }
    const existing = wordIndex.get(textHash(chunk.text))
    if (existing) {
      if (existing.state === 'unadded') {
        navigate(`/words/${existing.id}/edit`, { state: { addToCard: true } })
      }
      return
    }
    navigate('/words/new', {
      state: {
        word: chunk.text,
        kind: 'phrase',
        meaning: chunk.translation ?? '',
        collectionId: sentence.collection_id ?? defaultCollectionId,
        addToCard: true,
      },
    })
  }

  useEffect(() => {
    setTranslatedChunks(null)
    setTranslateError(null)
  }, [direction, text, manualMode, manualText])

  const translateMutation = useMutation({
    mutationFn: async () => {
      if (!llmConfig) {
        throw new Error(t('library.llmRequired'))
      }
      const trimmed = text.trim()
      const parts = manualMode ? parseManualParts(manualText) : null
      if (manualMode && (!parts || parts.length === 0)) {
        throw new Error(t('library.manualEmpty'))
      }
      const chunkResponse = await api.previewChunks(
        trimmed,
        parts && parts.length > 0 ? parts : null
      )
      return translateSentence(
        trimmed,
        chunkResponse.chunks.map((chunk) => chunk.text),
        llmConfig
      )
    },
    onSuccess: (result) => {
      setTranslation(result.translation)
      setTranslatedChunks(result.chunk_translations)
      setTranslateError(null)
    },
    onError: (error) => {
      setTranslateError(
        t('library.translateFailed', {
          message: error instanceof Error ? error.message : t('common.unknown'),
        })
      )
    },
  })
  const translating = translateMutation.isPending

  const generateEnglishMutation = useMutation({
    mutationFn: async () => {
      if (!llmConfig) {
        throw new Error(t('library.llmRequired'))
      }
      const chinese = translation.trim()
      if (!chinese) {
        throw new Error(t('library.needChinese'))
      }
      return translateChineseToEnglish(chinese, llmConfig)
    },
    onSuccess: (english) => {
      setText(english)
      if (manualMode) {
        setManualText('')
      }
      setTranslateError(null)
    },
    onError: (error) => {
      setTranslateError(
        t('library.generateEnglishFailed', {
          message: error instanceof Error ? error.message : t('common.unknown'),
        })
      )
    },
  })
  const generatingEnglish = generateEnglishMutation.isPending

  const saveMutation = useMutation({
    mutationFn: async ({
      payload,
      needsChunkTranslation,
    }: {
      payload: CreateSentencePayload
      needsChunkTranslation: boolean
    }) => {
      let nextPayload = payload
      const needsEnglishBackfill = isZhEn && !nextPayload.text.trim()
      if (needsEnglishBackfill) {
        if (!llmConfig) {
          throw new Error(t('library.llmRequired'))
        }
        const chinese = nextPayload.translation?.trim()
        if (!chinese) {
          throw new Error(t('library.needChinese'))
        }
        const english = await translateChineseToEnglish(chinese, llmConfig)
        if (english.length > MAX_TEXT_LENGTH) {
          throw new Error(t('library.sentenceTooLong'))
        }
        nextPayload = { ...nextPayload, text: english }
      }
      const needsAutoTranslation =
        !draft?.skipLlm &&
        llmConfig !== null &&
        (!nextPayload.translation ||
          (needsChunkTranslation && nextPayload.chunk_translations == null))
      if (needsAutoTranslation) {
        const chunkTexts =
          nextPayload.chunks && nextPayload.chunks.length > 0
            ? nextPayload.chunks
            : (await api.previewChunks(nextPayload.text, null)).chunks.map((chunk) => chunk.text)
        const generated = await translateSentence(nextPayload.text, chunkTexts, llmConfig)
        nextPayload = {
          ...nextPayload,
          translation: nextPayload.translation || generated.translation,
          chunk_translations: generated.chunk_translations,
        }
      }

      if (isEditing && sentence) {
        await api.updateSentence(sentence.id, nextPayload)
        if (draft?.addToCard) {
          await api.addSentenceCard(sentence.id)
        }
        return sentence.id
      }

      const created = await api.createSentence({
        ...nextPayload,
        voice: settings.voice,
        speed: settings.speed,
      })
      if (draft?.addToCard) {
        await api.addSentenceCard(created.id)
      }
      return created.id
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ['sentences'] })
      queryClient.invalidateQueries({ queryKey: ['sentence', id] })
      queryClient.invalidateQueries({ queryKey: ['collections'] })
      if (isEditing) {
        toast.success(t('common.saveSuccess'))
        goBack()
      } else {
        navigate(collectionPath)
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'duplicate_in_collection') {
        toast.error(error.message)
        return
      }
      setSaveError(
        error instanceof ApiError
          ? error.message
          : t('library.createFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    },
  })
  const saving = saveMutation.isPending

  const handleSave = () => {
    const trimmed = text.trim()
    const chineseTrimmed = translation.trim()
    if (isZhEn) {
      if (!chineseTrimmed) {
        setSaveError(t('library.needChinese'))
        return
      }
      if (chineseTrimmed.length > MAX_TRANSLATION_LENGTH) {
        setSaveError(t('library.translationTooLong'))
        return
      }
      if (!trimmed && !llmConfig) {
        setSaveError(t('library.needEnglish'))
        return
      }
    } else if (!trimmed) {
      setSaveError(t('library.needText'))
      return
    }
    if (trimmed.length > MAX_TEXT_LENGTH) {
      setSaveError(t('library.sentenceTooLong'))
      return
    }
    if (!isZhEn && chineseTrimmed.length > MAX_TRANSLATION_LENGTH) {
      setSaveError(t('library.translationTooLong'))
      return
    }
    const manualParts = manualMode ? parseManualParts(manualText) : null
    if (manualMode && (!manualParts || manualParts.length === 0)) {
      setSaveError(t('library.manualEmpty'))
      return
    }

    const textChanged = Boolean(sentence) && trimmed !== sentence?.text
    const translationUntouched =
      Boolean(sentence) && chineseTrimmed === (sentence?.translation ?? '').trim()
    const autoTranslate = !isZhEn && textChanged && translationUntouched && llmConfig !== null
    const payload: CreateSentencePayload = {
      text: trimmed,
      translation: autoTranslate ? null : chineseTrimmed || null,
      collection_id: collectionId ? Number(collectionId) : null,
      chunks: manualParts && manualParts.length > 0 ? manualParts : null,
      chunk_translations: draft?.skipLlm ? null : translatedChunks,
    }
    const needsChunkTranslation =
      !draft?.skipLlm &&
      llmConfig !== null &&
      (isZhEn || !isEditing || textChanged || Boolean(manualParts && manualParts.length > 0))

    setSaveError(null)
    saveMutation.mutate({ payload, needsChunkTranslation })
  }

  const handleAiGenerate = () => {
    if (!llmConfig) {
      setTranslateError(t('library.llmRequired'))
      return
    }
    if (!text.trim()) {
      setTranslateError(t('library.needText'))
      return
    }
    if (manualMode && (!manualParts || manualParts.length === 0)) {
      setTranslateError(t('library.manualEmpty'))
      return
    }
    if (!manualMode && !spacyReady) {
      return
    }
    setTranslateError(null)
    translateMutation.mutate()
  }

  const handleGenerateEnglish = () => {
    if (!llmConfig) {
      setTranslateError(t('library.llmRequired'))
      return
    }
    if (!translation.trim()) {
      setTranslateError(t('library.needChinese'))
      return
    }
    if (translation.trim().length > MAX_TRANSLATION_LENGTH) {
      setTranslateError(t('library.translationTooLong'))
      return
    }
    setTranslateError(null)
    generateEnglishMutation.mutate()
  }

  const aiGenerateDisabled =
    !llmConfig ||
    !text.trim() ||
    translating ||
    (manualMode ? !manualParts || manualParts.length === 0 : !spacyReady)
  const generateEnglishDisabled = !llmConfig || !translation.trim() || generatingEnglish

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
          <ArrowLeft />
          {t('common.back')}
        </Button>
        <div>
          <h1 className={s.Title}>{isEditing ? t('library.editTitle') : t('library.newTitle')}</h1>
        </div>
      </header>

      <div className={s.Card}>
        {loading && (
          <div className={s.Loading}>
            <LoaderCircle className={s.Spin} />
            <span>{t('common.loading')}</span>
          </div>
        )}

        {!loading && loadError && (
          <div className={s.LoadError}>
            <AlertCircle />
            <p>{loadError}</p>
            <Button variant="ghost" onClick={goBack}>
              {t('common.back')}
            </Button>
          </div>
        )}

        {!loading && !loadError && (
          <>
            <div className={s.Body}>
              {!isEditing && (
                <Field
                  label={t('library.directionLabel')}
                  hint={isZhEn ? t('library.directionZhEnHint') : t('library.directionEnZhHint')}
                >
                  <div className={s.DirectionGroup}>
                    <button
                      type="button"
                      className={cx(
                        s.DirectionOption,
                        direction === 'en_zh' && s.DirectionOptionActive
                      )}
                      onClick={() => setDirection('en_zh')}
                    >
                      {t('library.directionEnZh')}
                    </button>
                    <button
                      type="button"
                      className={cx(
                        s.DirectionOption,
                        direction === 'zh_en' && s.DirectionOptionActive
                      )}
                      onClick={() => setDirection('zh_en')}
                    >
                      {t('library.directionZhEn')}
                    </button>
                  </div>
                </Field>
              )}

              {isZhEn ? (
                <>
                  <Field
                    label={t('library.chineseTextLabel')}
                    labelExtra={`${translation.length}/${MAX_TRANSLATION_LENGTH}`}
                    htmlFor="sentence-editor-chinese"
                  >
                    <Textarea
                      id="sentence-editor-chinese"
                      value={translation}
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder={t('library.chineseTextPlaceholder')}
                      onChange={(event) => {
                        setTranslation(event.target.value)
                        if (manualMode) {
                          setManualText('')
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                          event.preventDefault()
                          handleSave()
                        }
                      }}
                    />
                  </Field>

                  <Field
                    label={t('library.textLabel')}
                    labelExtra={`${text.length}/${MAX_TEXT_LENGTH}`}
                    hint={
                      llmConfig ? (
                        t('library.englishAutoHint')
                      ) : (
                        <>
                          {t('library.llmRequired')}{' '}
                          <button
                            type="button"
                            className={s.LinkButton}
                            onClick={() => openSettings('models')}
                          >
                            {t('library.openSettings')}
                          </button>
                        </>
                      )
                    }
                    htmlFor="sentence-editor-text"
                  >
                    <div className={s.TranslationRow}>
                      <Input
                        id="sentence-editor-text"
                        value={text}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder={t('library.textPlaceholder')}
                        onChange={(event) => {
                          setText(event.target.value)
                          if (manualMode) {
                            setManualText('')
                          }
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                            event.preventDefault()
                            handleSave()
                          }
                        }}
                      />
                      <Button
                        variant="soft"
                        size="sm"
                        loading={generatingEnglish}
                        disabled={generateEnglishDisabled}
                        onClick={handleGenerateEnglish}
                      >
                        <Sparkles />
                        {generatingEnglish ? t('library.generating') : t('library.aiGenerate')}
                      </Button>
                    </div>
                    {translateError && <p className={s.GenerateError}>{translateError}</p>}
                  </Field>
                </>
              ) : (
                <>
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
                        if (manualMode) {
                          setManualText('')
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                          event.preventDefault()
                          handleSave()
                        }
                      }}
                    />
                  </Field>

                  <Field
                    label={t('library.translationLabel')}
                    labelExtra={t('common.optional')}
                    hint={
                      llmConfig ? (
                        t('library.translationAutoHint')
                      ) : (
                        <>
                          {t('library.llmRequired')}{' '}
                          <button
                            type="button"
                            className={s.LinkButton}
                            onClick={() => openSettings('models')}
                          >
                            {t('library.openSettings')}
                          </button>
                        </>
                      )
                    }
                    htmlFor="sentence-editor-translation"
                  >
                    <div className={s.TranslationRow}>
                      <Input
                        id="sentence-editor-translation"
                        value={translation}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder={t('library.translationPlaceholder')}
                        onChange={(event) => setTranslation(event.target.value)}
                      />
                      <Button
                        variant="soft"
                        size="sm"
                        loading={translating}
                        disabled={aiGenerateDisabled}
                        onClick={handleAiGenerate}
                      >
                        <Sparkles />
                        {translating ? t('library.generating') : t('library.aiGenerate')}
                      </Button>
                    </div>
                    {translateError && <p className={s.GenerateError}>{translateError}</p>}
                  </Field>
                </>
              )}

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
                    <Waypoints />
                    {t('library.previewTitle')}
                  </span>
                  <div className={s.PreviewActions}>
                    {previewLoading && <LoaderCircle className={s.Spin} />}
                    <button
                      type="button"
                      className={cx(s.ManualToggle, manualMode && s.ManualToggleActive)}
                      onClick={toggleManualMode}
                    >
                      <Scissors />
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

                {!text.trim() && (
                  <p className={s.PreviewEmpty}>
                    {isZhEn ? t('library.previewNeedEnglish') : t('library.previewEmpty')}
                  </p>
                )}
                {text.trim() && !manualMode && !spacyReady && !modelsLoading && (
                  <p className={s.PreviewEmpty}>{t('library.previewNeedModel')}</p>
                )}
                {text.trim() && (manualMode || spacyReady) && previewLoading && !preview && (
                  <p className={s.PreviewEmpty}>{t('library.previewLoading')}</p>
                )}
                {previewError && <p className={s.PreviewError}>{previewError}</p>}

                {preview && (
                  <>
                    <div className={s.ChunkList}>
                      {preview.chunks.map((chunk) => {
                        const text = chunk.text.trim()
                        const hash = textHash(text)
                        const wordEntry = wordIndex.get(hash)
                        const sentenceEntry = wordEntry ? undefined : sentenceIndex.get(hash)
                        const added = wordEntry !== undefined || sentenceEntry !== undefined
                        const viewPath = wordEntry
                          ? `/words/${wordEntry.id}`
                          : sentenceEntry && sentenceEntry.id !== sentence?.id
                            ? `/sentences/${sentenceEntry.id}`
                            : null
                        return (
                          <LabeledPill
                            key={chunk.index}
                            label={chunk.role_label}
                            variant="outline"
                            size="sm"
                          >
                            {isEditing && sentence && text ? (
                              <HoverPopover
                                actionLabel={added ? t('card.added') : t('card.addToCard')}
                                done={added}
                                onAction={() => openChunkDraft(chunk)}
                                onView={viewPath ? () => navigate(viewPath) : undefined}
                                onPlay={() => play(text)}
                                playDisabled={!ttsReady}
                                playLoading={audioLoading}
                              >
                                <span>{chunk.text}</span>
                              </HoverPopover>
                            ) : (
                              chunk.text
                            )}
                          </LabeledPill>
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
                  <AlertCircle />
                  <span>{saveError}</span>
                </div>
              )}
            </div>

            <footer className={s.Footer}>
              <Button variant="ghost" disabled={saving} onClick={goBack}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="primary"
                disabled={saving || (!spacyReady && !manualMode)}
                onClick={() => handleSave()}
              >
                {saving ? <LoaderCircle className={s.Spin} /> : <FileText />}
                {saving
                  ? t('library.saving')
                  : isEditing
                    ? t('library.saveChanges')
                    : t('library.save')}
              </Button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}

export default SentenceEditorPage
