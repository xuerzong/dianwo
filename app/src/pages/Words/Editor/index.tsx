import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, ApiError, contentsApi } from '@/api/client'
import { Button, CommandSelect, Field, Input, Spinner, Textarea } from '@dianwo.co/ui'
import { BackButton } from '@/components/BackButton'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/Breadcrumbs'
import { CollectionMultiSelect } from '@/components/CollectionMultiSelect'
import { EditorSectionTabs } from '@/components/EditorSectionTabs'
import { WordGenerateDialog } from '@/components/WordGenerateDialog'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useGoBack } from '@/hooks/useGoBack'
import { useIsMobileViewport } from '@/hooks/useIsMobileViewport'
import type { CollectionDetailState } from '@/lib/navigation'
import { useTranslate } from '@/services/i18n'
import { generateWordDetails } from '@/services/llm'
import type {
  Collection,
  SentenceLLMConfig,
  WordCollocation,
  WordExample,
  WordGenerateOptions,
  WordInflection,
  WordKind,
  WordSense,
} from '@/types'
import { cx } from '@/utils'
import { formatUpos, parseContent } from '@/utils/content'
import s from './index.module.less'

const normalizeCollocation = (collocation: WordCollocation): WordCollocation => ({
  ...collocation,
  examples:
    collocation.examples?.length > 0
      ? collocation.examples
      : collocation.example
        ? [{ sentence: collocation.example, translation: collocation.example_translation }]
        : [],
})

const mergeExamples = (
  existing: WordExample[],
  incoming: WordExample[],
  overwrite: boolean
): WordExample[] => {
  if (overwrite) {
    return incoming
  }
  const seen = new Set(existing.map((example) => example.sentence.trim().toLowerCase()))
  return [
    ...existing,
    ...incoming.filter((example) => {
      const key = example.sentence.trim().toLowerCase()
      if (seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    }),
  ]
}

const UPOS_VALUES = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'numeral',
  'article',
  'determiner',
  'auxiliary verb',
  'modal verb',
  'particle',
] as const

const INFLECTION_LABEL_KEYS = [
  'words.inflectionPlural',
  'words.inflectionThirdPerson',
  'words.inflectionPast',
  'words.inflectionPastParticiple',
  'words.inflectionPresentParticiple',
  'words.inflectionComparative',
  'words.inflectionSuperlative',
] as const

type MobileEditorSection = 'basic' | 'inflections' | 'senses' | 'collocations' | 'examples'

const DEFAULT_GENERATE_OPTIONS: WordGenerateOptions = {
  phonetic: true,
  meaning: true,
  inflections: true,
  collocations: true,
  collocation_examples: true,
  collocation_limit: 5,
  examples_per_collocation: 1,
  examples: true,
  example_limit: 3,
  overwrite_examples: false,
}

const WordEditorPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const isEditing = id !== undefined
  const wordId = id ?? ''
  const draft = useRef(
    location.state as {
      word?: string
      meaning?: string
      kind?: WordKind
      collectionIds?: string[]
      addToCard?: boolean
    } | null
  ).current
  const createDraft = !isEditing ? draft : null
  const collectionParam = searchParams.get('collection')
  const defaultCollectionIds =
    createDraft?.collectionIds ?? (collectionParam ? [collectionParam] : [])
  const kindParam: WordKind =
    createDraft?.kind === 'phrase' || searchParams.get('kind') === 'phrase' ? 'phrase' : 'word'
  const { settings } = useApp()
  const { isAuthenticated } = useAuth()
  const { openSettings } = useSettingsModal()

  const [word, setWord] = useState(createDraft?.word ?? '')
  const [phonetic, setPhonetic] = useState('')
  const [meaning, setMeaning] = useState(createDraft?.meaning ?? '')
  const [kind, setKind] = useState<WordKind>(kindParam)
  const [senses, setSenses] = useState<WordSense[]>([])
  const [activeSenseIndex, setActiveSenseIndex] = useState(0)
  const [inflections, setInflections] = useState<WordInflection[]>([])
  const [collocations, setCollocations] = useState<WordCollocation[]>([])
  const [examples, setExamples] = useState<WordExample[]>([])
  const [generateOptions, setGenerateOptions] =
    useState<WordGenerateOptions>(DEFAULT_GENERATE_OPTIONS)
  const [generateOpen, setGenerateOpen] = useState(false)
  const [collectionIds, setCollectionIds] = useState<string[]>(defaultCollectionIds)
  const [error, setError] = useState<string | null>(null)
  const mobile = useIsMobileViewport()
  const [mobileSection, setMobileSection] = useState<MobileEditorSection>('basic')
  const queryClient = useQueryClient()

  const wordQuery = useQuery({
    queryKey: ['content', wordId],
    queryFn: () => contentsApi.get(wordId),
    enabled: isEditing && Boolean(wordId),
    retry: false,
  })
  const collectionsQuery = useQuery({
    queryKey: ['collections'],
    queryFn: () => api.listCollections(),
  })
  const collections = collectionsQuery.data ?? []
  const loading = Boolean(isEditing && wordQuery.isLoading)
  let loadError: string | null = null
  if (isEditing) {
    if (!wordId) {
      loadError = t('words.loadFailed', { message: t('common.unknown') })
    } else if (wordQuery.isError) {
      loadError = t('words.loadFailed', {
        message: wordQuery.error instanceof Error ? wordQuery.error.message : t('common.unknown'),
      })
    }
  }

  const llm = useMemo<SentenceLLMConfig | null>(() => {
    const base_url = settings.llmBaseUrl.trim()
    const api_key = settings.llmApiKey.trim()
    const model = settings.llmModel.trim()
    return base_url && api_key && model ? { base_url, api_key, model } : null
  }, [settings.llmApiKey, settings.llmBaseUrl, settings.llmModel])
  const llmAvailable = isAuthenticated || llm !== null

  useEffect(() => {
    const next = wordQuery.data
    if (!next) {
      return
    }
    const parsed = parseContent(next)
    setWord(parsed.text)
    setPhonetic(parsed.meta.phonetic ?? '')
    setMeaning(parsed.translation ?? '')
    setKind(parsed.kind === 'phrase' ? 'phrase' : 'word')
    setSenses(parsed.meta.senses)
    setActiveSenseIndex(0)
    setInflections(parsed.meta.inflections)
    setCollocations(parsed.meta.collocations.map(normalizeCollocation))
    setExamples(parsed.meta.examples)
    setCollectionIds(parsed.collections.map((collection) => collection.id))
  }, [wordQuery.data])

  const backPath =
    isEditing && wordId
      ? `/contents/${wordId}`
      : collectionIds[0]
        ? `/collections/${collectionIds[0]}`
        : '/collections'
  const goBack = useGoBack(backPath)

  const generateMutation = useMutation({
    mutationFn: async (options: WordGenerateOptions) => {
      if (!llmAvailable) {
        throw new Error(t('words.llmRequired'))
      }
      return generateWordDetails(word.trim(), llm, kind, options)
    },
    onSuccess: (details, options) => {
      if (options.phonetic) {
        setPhonetic(details.phonetic ?? '')
      }
      if (options.inflections) {
        setInflections(details.inflections)
      }
      if (kind === 'word') {
        const generatedSenses = details.senses ?? []
        if ((options.meaning || options.collocations) && generatedSenses.length > 0) {
          setSenses(generatedSenses)
          setCollocations([])
        }
        if (options.meaning) {
          setMeaning(
            details.meaning ?? generatedSenses.map((sense) => sense.translation).join('；')
          )
        }
        if (options.collocations && generatedSenses.length === 0) {
          const generated = details.collocations.map(normalizeCollocation)
          setCollocations((previous) => {
            const next = previous.map((collocation) => ({
              ...collocation,
              examples: options.overwrite_examples ? [] : collocation.examples,
            }))
            for (const item of generated) {
              const existing = next.find(
                (collocation) =>
                  collocation.phrase.trim().toLowerCase() === item.phrase.trim().toLowerCase()
              )
              if (existing) {
                existing.examples = mergeExamples(existing.examples, item.examples, false)
                if (!existing.meaning && item.meaning) {
                  existing.meaning = item.meaning
                }
              } else {
                next.push(item)
              }
            }
            return next
          })
        }
      } else {
        if (options.meaning) {
          setMeaning(details.meaning ?? '')
        }
        if (options.examples) {
          setExamples((previous) =>
            mergeExamples(previous, details.examples ?? [], options.overwrite_examples)
          )
        }
      }
      setError(null)
    },
    onError: (nextError) => {
      setError(
        t('words.generateFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    },
  })
  const generating = generateMutation.isPending

  const generate = (options: WordGenerateOptions) => {
    if (!word.trim()) {
      setError(t('words.needWord'))
      return
    }
    if (!llmAvailable) {
      setError(t('words.llmRequired'))
      return
    }
    generateMutation.mutate(options)
  }

  const saveMutation = useMutation({
    mutationFn: async ({
      target,
      payload,
    }: {
      target: string
      payload: {
        phonetic: string | null
        meaning: string | null
        senses: WordSense[]
        inflections: WordInflection[]
        collocations: WordCollocation[]
        examples: WordExample[]
        collection_ids: string[]
      }
    }) => {
      if (isEditing) {
        await contentsApi.update(wordId, {
          translation: payload.meaning,
          phonetic: payload.phonetic,
          senses: payload.senses,
          inflections: payload.inflections,
          collocations: payload.collocations,
          examples: payload.examples,
          collection_ids: payload.collection_ids,
        })
        if (draft?.addToCard) {
          await contentsApi.putCard(wordId)
        }
        return wordId
      }
      const created = await contentsApi.create({
        kind,
        text: target,
        translation: payload.meaning,
        phonetic: payload.phonetic,
        senses: payload.senses,
        inflections: payload.inflections,
        collocations: payload.collocations,
        examples: payload.examples,
        collection_ids: payload.collection_ids,
      })
      if (draft?.addToCard) {
        await contentsApi.putCard(created.id)
      }
      return created.id
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ['contents'] })
      queryClient.invalidateQueries({ queryKey: ['content', id] })
      queryClient.invalidateQueries({ queryKey: ['collections'] })
      if (isEditing) {
        toast.success(t('common.saveSuccess'))
        goBack()
      } else if (collectionIds[0]) {
        navigate(`/collections/${collectionIds[0]}`)
      } else {
        navigate(`/contents/${id}`)
      }
    },
    onError: (nextError) => {
      if (nextError instanceof ApiError && nextError.code === 'duplicate_in_collection') {
        toast.error(nextError.message)
        return
      }
      setError(
        t(isEditing ? 'words.saveFailed' : 'words.addFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    },
  })
  const saving = saveMutation.isPending

  const save = () => {
    const target = word.trim()
    if (!target) {
      setError(t('words.needWord'))
      return
    }
    const cleanedInflections = inflections
      .map((item) => ({ label: item.label.trim(), form: item.form.trim() }))
      .filter((item) => item.label && item.form)
    const cleanedCollocations = collocations
      .map((item) => {
        const itemExamples = item.examples
          .map((example) => ({
            sentence: example.sentence.trim(),
            translation: example.translation?.trim() || null,
          }))
          .filter((example) => example.sentence)
        const firstExample = itemExamples[0]
        return {
          phrase: item.phrase.trim(),
          meaning: item.meaning?.trim() || null,
          example: firstExample?.sentence ?? null,
          example_translation: firstExample?.translation ?? null,
          examples: itemExamples,
        }
      })
      .filter((item) => item.phrase)
    const cleanedExamples = examples
      .map((item) => ({
        sentence: item.sentence.trim(),
        translation: item.translation?.trim() || null,
      }))
      .filter((item) => item.sentence)
    const cleanedSenses = senses
      .map((sense) => ({
        upos: sense.upos.trim(),
        translation: sense.translation.trim(),
        phrases: sense.phrases
          .map((phrase) => ({
            phrase: phrase.phrase.trim(),
            translation: phrase.translation.trim(),
            examples: phrase.examples
              .map((example) => ({
                sentence: example.sentence.trim(),
                translation: example.translation?.trim() || null,
              }))
              .filter((example) => example.sentence),
          }))
          .filter((phrase) => phrase.phrase && phrase.translation),
      }))
      .filter((sense) => sense.upos && sense.translation)

    setError(null)
    saveMutation.mutate({
      target,
      payload: {
        phonetic: phonetic.trim() || null,
        meaning: meaning.trim() || null,
        senses: cleanedSenses,
        inflections: cleanedInflections,
        collocations: cleanedCollocations,
        examples: cleanedExamples,
        collection_ids: collectionIds,
      },
    })
  }

  const updateInflection = (index: number, patch: Partial<WordInflection>) => {
    setInflections((items) =>
      items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
    )
  }

  const updateCollocation = (index: number, patch: Partial<WordCollocation>) => {
    setCollocations((items) =>
      items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
    )
  }

  const updateCollocationExample = (
    collocationIndex: number,
    exampleIndex: number,
    patch: Partial<WordExample>
  ) => {
    setCollocations((items) =>
      items.map((item, itemIndex) =>
        itemIndex === collocationIndex
          ? {
              ...item,
              examples: item.examples.map((example, index) =>
                index === exampleIndex ? { ...example, ...patch } : example
              ),
            }
          : item
      )
    )
  }

  const updateExample = (index: number, patch: Partial<WordExample>) => {
    setExamples((items) =>
      items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
    )
  }

  const updateSense = (index: number, patch: Partial<WordSense>) => {
    setSenses((items) =>
      items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
    )
  }

  const updateSensePhrase = (
    senseIndex: number,
    phraseIndex: number,
    patch: Partial<WordSense['phrases'][number]>
  ) => {
    setSenses((items) =>
      items.map((sense, itemIndex) =>
        itemIndex === senseIndex
          ? {
              ...sense,
              phrases: sense.phrases.map((phrase, index) =>
                index === phraseIndex ? { ...phrase, ...patch } : phrase
              ),
            }
          : sense
      )
    )
  }

  const updateSensePhraseExample = (
    senseIndex: number,
    phraseIndex: number,
    exampleIndex: number,
    patch: Partial<WordExample>
  ) => {
    setSenses((items) =>
      items.map((sense, itemIndex) => {
        if (itemIndex !== senseIndex) {
          return sense
        }
        return {
          ...sense,
          phrases: sense.phrases.map((phrase, index) => {
            if (index !== phraseIndex) {
              return phrase
            }
            return {
              ...phrase,
              examples: phrase.examples.map((example, currentIndex) => {
                if (currentIndex !== exampleIndex) {
                  return example
                }
                return { ...example, ...patch }
              }),
            }
          }),
        }
      })
    )
  }

  const currentSenseIndex = Math.min(activeSenseIndex, Math.max(senses.length - 1, 0))
  const activeSense = senses[currentSenseIndex] ?? null
  const mobileSections = useMemo<Array<{ key: MobileEditorSection; label: string }>>(() => {
    if (kind === 'phrase') {
      return [
        { key: 'basic', label: t('words.sectionBasic') },
        { key: 'examples', label: t('words.examples') },
      ]
    }
    const sections: Array<{ key: MobileEditorSection; label: string }> = [
      { key: 'basic', label: t('words.sectionBasic') },
      { key: 'inflections', label: t('words.inflections') },
      { key: 'senses', label: t('words.senses') },
    ]
    if (senses.length === 0) {
      sections.push({ key: 'collocations', label: t('words.collocations') })
    }
    return sections
  }, [kind, senses.length, t])

  useEffect(() => {
    if (!mobileSections.some((section) => section.key === mobileSection)) {
      setMobileSection('basic')
    }
  }, [mobileSection, mobileSections])

  const selectedCollections = collectionIds
    .map((collectionId) => collections.find((collection) => collection.id === collectionId))
    .filter((collection): collection is Collection => Boolean(collection))
  const primaryCollection = selectedCollections[0] ?? null
  const editorTitle = isEditing
    ? kind === 'phrase'
      ? t('words.editPhraseTitle')
      : t('words.editTitle')
    : kind === 'phrase'
      ? t('words.newPhraseTitle')
      : t('words.newTitle')
  const breadcrumbs: BreadcrumbItem[] = [{ label: t('collections.title'), to: '/collections' }]
  if (selectedCollections.length > 0) {
    breadcrumbs.push({
      label: selectedCollections.map((collection) => collection.name).join('、'),
      to: primaryCollection ? `/collections/${primaryCollection.id}` : undefined,
      state: primaryCollection
        ? ({ collection: primaryCollection } satisfies CollectionDetailState)
        : undefined,
    })
  } else {
    breadcrumbs.push({ label: t('collections.uncategorized') })
  }
  breadcrumbs.push({ label: editorTitle })

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <BackButton className={s.Back} onClick={goBack} />
        <div className={s.HeaderMain}>
          <Breadcrumbs items={breadcrumbs} />
        </div>
        {!loading && !loadError && (
          <div className={s.HeaderActions}>
            <Button
              variant="primary"
              size="sm"
              loading={saving}
              disabled={!word.trim()}
              onClick={() => save()}
            >
              {saving ? t('words.saving') : t('common.save')}
            </Button>
          </div>
        )}
      </header>

      <div className={s.Card}>
        {loading && (
          <div className={s.Loading}>
            <Spinner className={s.Spin} />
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
            {mobile && (
              <EditorSectionTabs
                items={mobileSections}
                active={mobileSection}
                onChange={(key) => setMobileSection(key as MobileEditorSection)}
              />
            )}
            <div className={s.Body}>
              {(!mobile || mobileSection === 'basic') && (
                <>
                  <Field label={t('words.kindLabel')} htmlFor="word-editor-kind">
                    <CommandSelect
                      id="word-editor-kind"
                      value={kind}
                      options={[
                        { value: 'word', label: t('words.kindWord') },
                        { value: 'phrase', label: t('words.kindPhrase') },
                      ]}
                      onValueChange={(value) => setKind(value === 'phrase' ? 'phrase' : 'word')}
                      ariaLabel={t('words.kindLabel')}
                      disabled={isEditing}
                    />
                  </Field>

                  <Field
                    label={kind === 'phrase' ? t('words.phraseLabel') : t('words.wordLabel')}
                    htmlFor="word-editor-word"
                    hint={kind === 'phrase' ? t('words.phraseHint') : t('words.wordHint')}
                  >
                    <Input
                      id="word-editor-word"
                      value={word}
                      autoFocus={!isEditing}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      disabled={isEditing}
                      maxLength={100}
                      placeholder={
                        kind === 'phrase' ? t('words.phrasePlaceholder') : t('words.addPlaceholder')
                      }
                      onChange={(event) => setWord(event.target.value)}
                    />
                  </Field>

                  <div className={s.GenerateRow}>
                    <Button
                      variant="soft"
                      size="sm"
                      loading={generating}
                      disabled={!llmAvailable || !word.trim()}
                      onClick={() => setGenerateOpen(true)}
                    >
                      <Sparkles />
                      {generating
                        ? t('words.generating')
                        : isEditing
                          ? t('words.generate')
                          : t('words.generateNew')}
                    </Button>
                    {!llmAvailable && (
                      <p className={s.Hint}>
                        {t('words.llmRequired')}{' '}
                        <button
                          type="button"
                          className={s.LinkButton}
                          onClick={() => openSettings('models')}
                        >
                          {t('words.openSettings')}
                        </button>
                      </p>
                    )}
                  </div>

                  {kind === 'word' && (
                    <Field label={t('words.phonetic')} htmlFor="word-editor-phonetic">
                      <Input
                        id="word-editor-phonetic"
                        value={phonetic}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={100}
                        placeholder="/ˈæpəl/"
                        onChange={(event) => setPhonetic(event.target.value)}
                      />
                    </Field>
                  )}

                  <Field label={t('words.meaning')} htmlFor="word-editor-meaning">
                    <Textarea
                      id="word-editor-meaning"
                      value={meaning}
                      rows={3}
                      placeholder={
                        kind === 'phrase'
                          ? t('words.phraseMeaningPlaceholder')
                          : t('words.meaningPlaceholder')
                      }
                      onChange={(event) => setMeaning(event.target.value)}
                    />
                  </Field>

                  <Field label={t('library.collectionLabel')} htmlFor="word-editor-collection">
                    <CollectionMultiSelect
                      id="word-editor-collection"
                      collections={collections}
                      value={collectionIds}
                      onChange={setCollectionIds}
                      ariaLabel={t('library.collectionLabel')}
                    />
                  </Field>
                </>
              )}

              {kind === 'word' && (
                <>
                  {(!mobile || mobileSection === 'inflections') && (
                    <section className={cx(s.Section, s.Block)}>
                      <div className={s.SectionHead}>
                        <h2>{t('words.inflections')}</h2>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            setInflections((items) => [{ label: '', form: '' }, ...items])
                          }
                        >
                          <Plus />
                          {t('words.addInflection')}
                        </Button>
                      </div>
                      {inflections.length === 0 ? (
                        <p className={s.Muted}>{t('words.noInflections')}</p>
                      ) : (
                        <div className={s.InflectionList}>
                          {inflections.map((inflection, index) => (
                            <div key={index} className={s.InflectionRow}>
                              <CommandSelect
                                value={inflection.label}
                                ariaLabel={t('words.inflectionLabel')}
                                placeholder={t('words.inflectionLabel')}
                                options={[
                                  ...(inflection.label &&
                                  !INFLECTION_LABEL_KEYS.some((key) => t(key) === inflection.label)
                                    ? [{ value: inflection.label, label: inflection.label }]
                                    : []),
                                  ...INFLECTION_LABEL_KEYS.map((key) => ({
                                    value: t(key),
                                    label: t(key),
                                  })),
                                ]}
                                onValueChange={(value) => updateInflection(index, { label: value })}
                              />
                              <Input
                                value={inflection.form}
                                maxLength={100}
                                placeholder={t('words.inflectionForm')}
                                aria-label={t('words.inflectionForm')}
                                onChange={(event) =>
                                  updateInflection(index, { form: event.target.value })
                                }
                              />
                              <Button
                                variant="ghost"
                                icon
                                size="sm"
                                aria-label={t('words.remove')}
                                onClick={() =>
                                  setInflections((items) => items.filter((_, i) => i !== index))
                                }
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {(!mobile || mobileSection === 'senses') && (
                    <section className={cx(s.Section, s.Block)}>
                      <div className={s.SectionHead}>
                        <h2>{t('words.senses')}</h2>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setSenses((items) => [
                              { upos: '', translation: '', phrases: [] },
                              ...items,
                            ])
                            setActiveSenseIndex(0)
                          }}
                        >
                          <Plus />
                          {t('words.addSense')}
                        </Button>
                      </div>
                      {senses.length === 0 ? (
                        <p className={s.Muted}>{t('words.noSenses')}</p>
                      ) : (
                        <>
                          <div
                            className={s.SenseTabs}
                            role="tablist"
                            aria-label={t('words.senses')}
                          >
                            {senses.map((sense, index) => (
                              <button
                                key={index}
                                type="button"
                                role="tab"
                                aria-selected={index === currentSenseIndex}
                                className={s.SenseTab}
                                onClick={() => setActiveSenseIndex(index)}
                              >
                                {formatUpos(sense.upos) || t('words.newSenseTab')}
                              </button>
                            ))}
                          </div>
                          {activeSense && (
                            <div className={s.CollocationList}>
                              <article className={s.Collocation}>
                                <div className={s.CollocationHead}>
                                  <CommandSelect
                                    value={activeSense.upos}
                                    ariaLabel={t('words.upos')}
                                    placeholder={t('words.uposPlaceholder')}
                                    options={[
                                      ...(activeSense.upos &&
                                      !UPOS_VALUES.some((value) => value === activeSense.upos)
                                        ? [
                                            {
                                              value: activeSense.upos,
                                              label: formatUpos(activeSense.upos),
                                            },
                                          ]
                                        : []),
                                      ...UPOS_VALUES.map((value) => ({
                                        value,
                                        label: formatUpos(value),
                                      })),
                                    ]}
                                    onValueChange={(value) =>
                                      updateSense(currentSenseIndex, { upos: value })
                                    }
                                  />
                                  <Button
                                    variant="ghost"
                                    icon
                                    size="sm"
                                    aria-label={t('words.remove')}
                                    onClick={() => {
                                      const next = senses.filter(
                                        (_, index) => index !== currentSenseIndex
                                      )
                                      setSenses(next)
                                      setActiveSenseIndex(
                                        Math.max(0, Math.min(currentSenseIndex, next.length - 1))
                                      )
                                    }}
                                  >
                                    <Trash2 />
                                  </Button>
                                </div>
                                <Input
                                  value={activeSense.translation}
                                  maxLength={1000}
                                  placeholder={t('words.senseTranslation')}
                                  aria-label={t('words.senseTranslation')}
                                  onChange={(event) =>
                                    updateSense(currentSenseIndex, {
                                      translation: event.target.value,
                                    })
                                  }
                                />
                                <div className={s.PhraseList}>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() =>
                                      updateSense(currentSenseIndex, {
                                        phrases: [
                                          { phrase: '', translation: '', examples: [] },
                                          ...activeSense.phrases,
                                        ],
                                      })
                                    }
                                  >
                                    <Plus />
                                    {t('words.addPhrase')}
                                  </Button>
                                  {activeSense.phrases.map((phrase, phraseIndex) => (
                                    <div key={phraseIndex} className={s.Phrase}>
                                      <div className={s.CollocationHead}>
                                        <Input
                                          value={phrase.phrase}
                                          maxLength={200}
                                          placeholder={t('words.collocationPhrase')}
                                          aria-label={t('words.collocationPhrase')}
                                          onChange={(event) =>
                                            updateSensePhrase(currentSenseIndex, phraseIndex, {
                                              phrase: event.target.value,
                                            })
                                          }
                                        />
                                        <Button
                                          variant="ghost"
                                          icon
                                          size="sm"
                                          aria-label={t('words.remove')}
                                          onClick={() =>
                                            updateSense(currentSenseIndex, {
                                              phrases: activeSense.phrases.filter(
                                                (_, index) => index !== phraseIndex
                                              ),
                                            })
                                          }
                                        >
                                          <Trash2 />
                                        </Button>
                                      </div>
                                      <Input
                                        value={phrase.translation}
                                        maxLength={1000}
                                        placeholder={t('words.phraseTranslation')}
                                        aria-label={t('words.phraseTranslation')}
                                        onChange={(event) =>
                                          updateSensePhrase(currentSenseIndex, phraseIndex, {
                                            translation: event.target.value,
                                          })
                                        }
                                      />
                                      <div className={s.ExampleList}>
                                        {phrase.examples.map((example, exampleIndex) => (
                                          <div key={exampleIndex} className={s.ExampleRow}>
                                            <Input
                                              value={example.sentence}
                                              maxLength={300}
                                              placeholder={t('words.collocationExample')}
                                              aria-label={t('words.collocationExample')}
                                              onChange={(event) =>
                                                updateSensePhraseExample(
                                                  currentSenseIndex,
                                                  phraseIndex,
                                                  exampleIndex,
                                                  { sentence: event.target.value }
                                                )
                                              }
                                            />
                                            <Input
                                              value={example.translation ?? ''}
                                              maxLength={300}
                                              placeholder={t('words.collocationTranslation')}
                                              aria-label={t('words.collocationTranslation')}
                                              onChange={(event) =>
                                                updateSensePhraseExample(
                                                  currentSenseIndex,
                                                  phraseIndex,
                                                  exampleIndex,
                                                  { translation: event.target.value }
                                                )
                                              }
                                            />
                                            <Button
                                              variant="ghost"
                                              icon
                                              size="sm"
                                              aria-label={t('words.remove')}
                                              onClick={() =>
                                                updateSensePhrase(currentSenseIndex, phraseIndex, {
                                                  examples: phrase.examples.filter(
                                                    (_, index) => index !== exampleIndex
                                                  ),
                                                })
                                              }
                                            >
                                              <Trash2 />
                                            </Button>
                                          </div>
                                        ))}
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() =>
                                            updateSensePhrase(currentSenseIndex, phraseIndex, {
                                              examples: [
                                                { sentence: '', translation: null },
                                                ...phrase.examples,
                                              ],
                                            })
                                          }
                                        >
                                          <Plus />
                                          {t('words.addCollocationExample')}
                                        </Button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </article>
                            </div>
                          )}
                        </>
                      )}
                    </section>
                  )}

                  {senses.length === 0 && (!mobile || mobileSection === 'collocations') && (
                    <section className={s.Section}>
                      <div className={s.SectionHead}>
                        <h2>{t('words.collocations')}</h2>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setCollocations((items) => [
                              ...items,
                              {
                                phrase: '',
                                meaning: null,
                                example: null,
                                example_translation: null,
                                examples: [],
                              },
                            ])
                          }
                        >
                          <Plus />
                          {t('words.addCollocation')}
                        </Button>
                      </div>
                      {collocations.length === 0 ? (
                        <p className={s.Muted}>{t('words.noCollocations')}</p>
                      ) : (
                        <div className={s.CollocationList}>
                          {collocations.map((collocation, index) => (
                            <article key={index} className={s.Collocation}>
                              <div className={s.CollocationHead}>
                                <Input
                                  value={collocation.phrase}
                                  maxLength={120}
                                  placeholder={t('words.collocationPhrase')}
                                  aria-label={t('words.collocationPhrase')}
                                  onChange={(event) =>
                                    updateCollocation(index, { phrase: event.target.value })
                                  }
                                />
                                <Button
                                  variant="ghost"
                                  icon
                                  size="sm"
                                  aria-label={t('words.remove')}
                                  onClick={() =>
                                    setCollocations((items) => items.filter((_, i) => i !== index))
                                  }
                                >
                                  <Trash2 />
                                </Button>
                              </div>
                              <Input
                                value={collocation.meaning ?? ''}
                                maxLength={200}
                                placeholder={t('words.collocationMeaning')}
                                aria-label={t('words.collocationMeaning')}
                                onChange={(event) =>
                                  updateCollocation(index, { meaning: event.target.value })
                                }
                              />
                              <div className={s.ExampleList}>
                                {collocation.examples.map((example, exampleIndex) => (
                                  <div key={exampleIndex} className={s.ExampleRow}>
                                    <Input
                                      value={example.sentence}
                                      maxLength={300}
                                      placeholder={t('words.collocationExample')}
                                      aria-label={t('words.collocationExample')}
                                      onChange={(event) =>
                                        updateCollocationExample(index, exampleIndex, {
                                          sentence: event.target.value,
                                        })
                                      }
                                    />
                                    <Input
                                      value={example.translation ?? ''}
                                      maxLength={300}
                                      placeholder={t('words.collocationTranslation')}
                                      aria-label={t('words.collocationTranslation')}
                                      onChange={(event) =>
                                        updateCollocationExample(index, exampleIndex, {
                                          translation: event.target.value,
                                        })
                                      }
                                    />
                                    <Button
                                      variant="ghost"
                                      icon
                                      size="sm"
                                      aria-label={t('words.remove')}
                                      onClick={() =>
                                        updateCollocation(index, {
                                          examples: collocation.examples.filter(
                                            (_, itemIndex) => itemIndex !== exampleIndex
                                          ),
                                        })
                                      }
                                    >
                                      <Trash2 />
                                    </Button>
                                  </div>
                                ))}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    updateCollocation(index, {
                                      examples: [
                                        ...collocation.examples,
                                        { sentence: '', translation: null },
                                      ],
                                    })
                                  }
                                >
                                  <Plus />
                                  {t('words.addCollocationExample')}
                                </Button>
                              </div>
                            </article>
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}

              {kind === 'phrase' && (!mobile || mobileSection === 'examples') && (
                <section className={s.Section}>
                  <div className={s.SectionHead}>
                    <h2>{t('words.examples')}</h2>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setExamples((items) => [...items, { sentence: '', translation: null }])
                      }
                    >
                      <Plus />
                      {t('words.addExample')}
                    </Button>
                  </div>
                  {examples.length === 0 ? (
                    <p className={s.Muted}>{t('words.noExamples')}</p>
                  ) : (
                    <div className={s.CollocationList}>
                      {examples.map((example, index) => (
                        <article key={index} className={s.Collocation}>
                          <div className={s.CollocationHead}>
                            <Input
                              value={example.sentence}
                              maxLength={300}
                              placeholder={t('words.exampleSentence')}
                              aria-label={t('words.exampleSentence')}
                              onChange={(event) =>
                                updateExample(index, { sentence: event.target.value })
                              }
                            />
                            <Button
                              variant="ghost"
                              icon
                              size="sm"
                              aria-label={t('words.remove')}
                              onClick={() =>
                                setExamples((items) => items.filter((_, i) => i !== index))
                              }
                            >
                              <Trash2 />
                            </Button>
                          </div>
                          <Input
                            value={example.translation ?? ''}
                            maxLength={300}
                            placeholder={t('words.exampleTranslation')}
                            aria-label={t('words.exampleTranslation')}
                            onChange={(event) =>
                              updateExample(index, { translation: event.target.value })
                            }
                          />
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {error && (
                <div className={s.ErrorBanner}>
                  <AlertCircle />
                  <span>{error}</span>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <WordGenerateDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        kind={kind}
        options={generateOptions}
        onConfirm={(options) => {
          setGenerateOptions(options)
          generate(options)
        }}
      />
    </div>
  )
}

export default WordEditorPage
