import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, ChevronRight, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, ApiError, contentsApi } from '@/api/client'
import { Button, CommandSelect, Field, Input, Spinner, Textarea } from '@dianwo.co/ui'
import { BackButton } from '@/components/BackButton'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/Breadcrumbs'
import { CollectionMultiSelect } from '@/components/CollectionMultiSelect'
import { EditorSectionTabs } from '@/components/EditorSectionTabs'
import {
  WordCollocationDialog,
  WordExampleDialog,
  WordInflectionDialog,
  WordPhraseDialog,
  WordSenseDialog,
  type WordCollocationDialogValue,
  type WordPhraseDialogValue,
  type WordSenseDialogValue,
} from '@/components/WordEntryDialogs'
import { WordGenerateDialog } from '@/components/WordGenerateDialog'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useGoBack } from '@/hooks/useGoBack'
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

type EditorSectionKey = 'basic' | 'inflections' | 'senses' | 'collocations' | 'examples'

type ExampleTarget =
  | { type: 'sensePhrase'; senseIndex: number; phraseIndex: number }
  | { type: 'collocation'; collocationIndex: number }
  | { type: 'content' }

interface InflectionDialogState {
  index: number | null
  value: WordInflection
}

interface SenseDialogState {
  index: number | null
  value: WordSenseDialogValue
}

interface PhraseDialogState {
  senseIndex: number
  phraseIndex: number | null
  value: WordPhraseDialogValue
}

interface CollocationDialogState {
  index: number | null
  value: WordCollocationDialogValue
}

interface ExampleDialogState {
  target: ExampleTarget
  index: number | null
  value: WordExample
}

const EMPTY_INFLECTION: WordInflection = { label: '', form: '' }
const EMPTY_SENSE: WordSenseDialogValue = { upos: '', translation: '' }
const EMPTY_PHRASE: WordPhraseDialogValue = { phrase: '', translation: '' }
const EMPTY_COLLOCATION: WordCollocationDialogValue = { phrase: '', meaning: null }
const EMPTY_EXAMPLE: WordExample = { sentence: '', translation: null }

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
  const [inflectionDialog, setInflectionDialog] = useState<InflectionDialogState | null>(null)
  const [senseDialog, setSenseDialog] = useState<SenseDialogState | null>(null)
  const [phraseDialog, setPhraseDialog] = useState<PhraseDialogState | null>(null)
  const [collocationDialog, setCollocationDialog] = useState<CollocationDialogState | null>(null)
  const [exampleDialog, setExampleDialog] = useState<ExampleDialogState | null>(null)
  const [activeSection, setActiveSection] = useState<EditorSectionKey>('basic')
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

  const handleSaveInflection = (value: WordInflection) => {
    const targetIndex = inflectionDialog?.index ?? null
    setInflections((items) =>
      targetIndex === null
        ? [value, ...items]
        : items.map((item, itemIndex) => (itemIndex === targetIndex ? value : item))
    )
    setInflectionDialog(null)
  }

  const handleDeleteInflection = () => {
    if (!inflectionDialog || inflectionDialog.index === null) {
      return
    }
    const targetIndex = inflectionDialog.index
    setInflections((items) => items.filter((_, itemIndex) => itemIndex !== targetIndex))
    setInflectionDialog(null)
  }

  const handleSaveSense = (value: WordSenseDialogValue) => {
    const targetIndex = senseDialog?.index ?? null
    if (targetIndex === null) {
      setSenses((items) => [{ ...value, phrases: [] }, ...items])
      setActiveSenseIndex(0)
    } else {
      setSenses((items) =>
        items.map((item, itemIndex) => (itemIndex === targetIndex ? { ...item, ...value } : item))
      )
    }
    setSenseDialog(null)
  }

  const handleSavePhrase = (value: WordPhraseDialogValue) => {
    if (!phraseDialog) {
      return
    }
    const { senseIndex, phraseIndex } = phraseDialog
    setSenses((items) =>
      items.map((sense, itemIndex) => {
        if (itemIndex !== senseIndex) {
          return sense
        }
        if (phraseIndex === null) {
          return { ...sense, phrases: [{ ...value, examples: [] }, ...sense.phrases] }
        }
        return {
          ...sense,
          phrases: sense.phrases.map((phrase, index) =>
            index === phraseIndex ? { ...phrase, ...value } : phrase
          ),
        }
      })
    )
    setPhraseDialog(null)
  }

  const handleSaveCollocation = (value: WordCollocationDialogValue) => {
    const targetIndex = collocationDialog?.index ?? null
    if (targetIndex === null) {
      setCollocations((items) => [
        ...items,
        {
          phrase: value.phrase,
          meaning: value.meaning,
          example: null,
          example_translation: null,
          examples: [],
        },
      ])
    } else {
      setCollocations((items) =>
        items.map((item, itemIndex) => (itemIndex === targetIndex ? { ...item, ...value } : item))
      )
    }
    setCollocationDialog(null)
  }

  const handleSaveExample = (value: WordExample) => {
    if (!exampleDialog) {
      return
    }
    const { target, index: targetIndex } = exampleDialog
    if (target.type === 'sensePhrase') {
      setSenses((items) =>
        items.map((sense, senseIndex) => {
          if (senseIndex !== target.senseIndex) {
            return sense
          }
          return {
            ...sense,
            phrases: sense.phrases.map((phrase, phraseIndex) => {
              if (phraseIndex !== target.phraseIndex) {
                return phrase
              }
              return {
                ...phrase,
                examples:
                  targetIndex === null
                    ? [value, ...phrase.examples]
                    : phrase.examples.map((example, exampleIndex) =>
                        exampleIndex === targetIndex ? value : example
                      ),
              }
            }),
          }
        })
      )
    } else if (target.type === 'collocation') {
      setCollocations((items) =>
        items.map((item, itemIndex) => {
          if (itemIndex !== target.collocationIndex) {
            return item
          }
          return {
            ...item,
            examples:
              targetIndex === null
                ? [...item.examples, value]
                : item.examples.map((example, exampleIndex) =>
                    exampleIndex === targetIndex ? value : example
                  ),
          }
        })
      )
    } else {
      setExamples((items) =>
        targetIndex === null
          ? [...items, value]
          : items.map((example, exampleIndex) => (exampleIndex === targetIndex ? value : example))
      )
    }
    setExampleDialog(null)
  }

  const handleDeleteExample = (target: ExampleTarget, exampleIndex: number) => {
    if (target.type === 'sensePhrase') {
      setSenses((items) =>
        items.map((sense, senseIndex) => {
          if (senseIndex !== target.senseIndex) {
            return sense
          }
          return {
            ...sense,
            phrases: sense.phrases.map((phrase, phraseIndex) => {
              if (phraseIndex !== target.phraseIndex) {
                return phrase
              }
              return {
                ...phrase,
                examples: phrase.examples.filter((_, index) => index !== exampleIndex),
              }
            }),
          }
        })
      )
      return
    }
    if (target.type === 'collocation') {
      setCollocations((items) =>
        items.map((item, itemIndex) => {
          if (itemIndex !== target.collocationIndex) {
            return item
          }
          return {
            ...item,
            examples: item.examples.filter((_, index) => index !== exampleIndex),
          }
        })
      )
      return
    }
    setExamples((items) => items.filter((_, index) => index !== exampleIndex))
  }

  const currentSenseIndex = Math.min(activeSenseIndex, Math.max(senses.length - 1, 0))
  const activeSense = senses[currentSenseIndex] ?? null
  const editorSections = useMemo<Array<{ key: EditorSectionKey; label: string }>>(() => {
    if (kind === 'phrase') {
      return [
        { key: 'basic', label: t('words.sectionBasic') },
        { key: 'examples', label: t('words.examples') },
      ]
    }
    const items: Array<{ key: EditorSectionKey; label: string }> = [
      { key: 'basic', label: t('words.sectionBasic') },
      { key: 'inflections', label: t('words.inflections') },
      { key: 'senses', label: t('words.senses') },
    ]
    if (senses.length === 0) {
      items.push({ key: 'collocations', label: t('words.collocations') })
    }
    return items
  }, [kind, senses.length, t])

  useEffect(() => {
    if (!editorSections.some((section) => section.key === activeSection)) {
      setActiveSection('basic')
    }
  }, [activeSection, editorSections])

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

  let sectionAction: React.ReactNode = null
  if (activeSection === 'inflections') {
    sectionAction = (
      <Button
        variant="primary"
        size="sm"
        onClick={() => setInflectionDialog({ index: null, value: { ...EMPTY_INFLECTION } })}
      >
        <Plus />
        {t('words.addInflection')}
      </Button>
    )
  } else if (activeSection === 'senses') {
    sectionAction = (
      <Button
        variant="primary"
        size="sm"
        onClick={() => setSenseDialog({ index: null, value: { ...EMPTY_SENSE } })}
      >
        <Plus />
        {t('words.addSense')}
      </Button>
    )
  } else if (activeSection === 'collocations') {
    sectionAction = (
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setCollocationDialog({ index: null, value: { ...EMPTY_COLLOCATION } })}
      >
        <Plus />
        {t('words.addCollocation')}
      </Button>
    )
  } else if (activeSection === 'examples') {
    sectionAction = (
      <Button
        variant="ghost"
        size="sm"
        onClick={() =>
          setExampleDialog({
            target: { type: 'content' },
            index: null,
            value: { ...EMPTY_EXAMPLE },
          })
        }
      >
        <Plus />
        {t('words.addExample')}
      </Button>
    )
  }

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
            <EditorSectionTabs
              items={editorSections}
              active={activeSection}
              onChange={(key) => setActiveSection(key as EditorSectionKey)}
              actions={sectionAction}
            />
            <div className={s.Body}>
              {activeSection === 'basic' && (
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
                  {activeSection === 'inflections' && (
                    <section className={s.Section}>
                      {inflections.length === 0 ? (
                        <p className={s.Muted}>{t('words.noInflections')}</p>
                      ) : (
                        <div className={s.InflectionList}>
                          {inflections.map((inflection, index) => (
                            <button
                              key={index}
                              type="button"
                              className={s.InflectionItem}
                              onClick={() =>
                                setInflectionDialog({
                                  index,
                                  value: { ...inflection },
                                })
                              }
                            >
                              <div className={s.InflectionText}>
                                <strong className={s.InflectionLabel}>{inflection.label}</strong>
                                <span className={s.InflectionForm}>{inflection.form}</span>
                              </div>
                              <ChevronRight className={s.InflectionChevron} />
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {activeSection === 'senses' && (
                    <section className={s.Section}>
                      {senses.length === 0 ? (
                        <p className={s.Muted}>{t('words.noSenses')}</p>
                      ) : (
                        <>
                          <div className={s.SenseBar}>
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
                              <div className={s.SenseActions}>
                                <Button
                                  variant="ghost"
                                  icon
                                  size="sm"
                                  title={t('common.edit')}
                                  aria-label={t('common.edit')}
                                  onClick={() =>
                                    setSenseDialog({
                                      index: currentSenseIndex,
                                      value: {
                                        upos: activeSense.upos,
                                        translation: activeSense.translation,
                                      },
                                    })
                                  }
                                >
                                  <Pencil />
                                </Button>
                                <Button
                                  variant="ghost"
                                  icon
                                  size="sm"
                                  title={t('words.remove')}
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
                            )}
                          </div>
                          {activeSense && (
                            <div className={s.SenseBody}>
                              <p className={s.SenseTranslation}>{activeSense.translation}</p>
                              <div className={s.SubHead}>
                                <span className={s.SubLabel}>{t('words.phraseLabel')}</span>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    setPhraseDialog({
                                      senseIndex: currentSenseIndex,
                                      phraseIndex: null,
                                      value: { ...EMPTY_PHRASE },
                                    })
                                  }
                                >
                                  <Plus />
                                  {t('words.addPhrase')}
                                </Button>
                              </div>
                              <div className={s.PhraseList}>
                                {activeSense.phrases.length === 0 ? (
                                  <p className={s.Muted}>{t('words.noPhrases')}</p>
                                ) : (
                                  activeSense.phrases.map((phrase, phraseIndex) => (
                                    <article key={phraseIndex} className={s.Phrase}>
                                      <div className={s.EntryRow}>
                                        <div className={s.EntryMain}>
                                          <strong className={s.EntryTitle}>{phrase.phrase}</strong>
                                          <span className={s.EntryText}>{phrase.translation}</span>
                                        </div>
                                        <div className={s.EntryActions}>
                                          <Button
                                            variant="ghost"
                                            icon
                                            size="sm"
                                            title={t('common.edit')}
                                            aria-label={t('common.edit')}
                                            onClick={() =>
                                              setPhraseDialog({
                                                senseIndex: currentSenseIndex,
                                                phraseIndex,
                                                value: {
                                                  phrase: phrase.phrase,
                                                  translation: phrase.translation,
                                                },
                                              })
                                            }
                                          >
                                            <Pencil />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            icon
                                            size="sm"
                                            title={t('words.remove')}
                                            aria-label={t('words.remove')}
                                            onClick={() => {
                                              setSenses((items) =>
                                                items.map((sense, senseIndex) => {
                                                  if (senseIndex !== currentSenseIndex) {
                                                    return sense
                                                  }
                                                  return {
                                                    ...sense,
                                                    phrases: sense.phrases.filter(
                                                      (_, index) => index !== phraseIndex
                                                    ),
                                                  }
                                                })
                                              )
                                            }}
                                          >
                                            <Trash2 />
                                          </Button>
                                        </div>
                                      </div>
                                      <div className={s.ExampleList}>
                                        {phrase.examples.map((example, exampleIndex) => (
                                          <div key={exampleIndex} className={s.EntryItem}>
                                            <div className={s.EntryMain}>
                                              <span className={s.ExampleSentence}>
                                                {example.sentence}
                                              </span>
                                              {example.translation && (
                                                <span className={s.EntryText}>
                                                  {example.translation}
                                                </span>
                                              )}
                                            </div>
                                            <div className={s.EntryActions}>
                                              <Button
                                                variant="ghost"
                                                icon
                                                size="sm"
                                                title={t('common.edit')}
                                                aria-label={t('common.edit')}
                                                onClick={() =>
                                                  setExampleDialog({
                                                    target: {
                                                      type: 'sensePhrase',
                                                      senseIndex: currentSenseIndex,
                                                      phraseIndex,
                                                    },
                                                    index: exampleIndex,
                                                    value: { ...example },
                                                  })
                                                }
                                              >
                                                <Pencil />
                                              </Button>
                                              <Button
                                                variant="ghost"
                                                icon
                                                size="sm"
                                                title={t('words.remove')}
                                                aria-label={t('words.remove')}
                                                onClick={() =>
                                                  handleDeleteExample(
                                                    {
                                                      type: 'sensePhrase',
                                                      senseIndex: currentSenseIndex,
                                                      phraseIndex,
                                                    },
                                                    exampleIndex
                                                  )
                                                }
                                              >
                                                <Trash2 />
                                              </Button>
                                            </div>
                                          </div>
                                        ))}
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() =>
                                            setExampleDialog({
                                              target: {
                                                type: 'sensePhrase',
                                                senseIndex: currentSenseIndex,
                                                phraseIndex,
                                              },
                                              index: null,
                                              value: { ...EMPTY_EXAMPLE },
                                            })
                                          }
                                        >
                                          <Plus />
                                          {t('words.addCollocationExample')}
                                        </Button>
                                      </div>
                                    </article>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </section>
                  )}

                  {senses.length === 0 && activeSection === 'collocations' && (
                    <section className={s.Section}>
                      {collocations.length === 0 ? (
                        <p className={s.Muted}>{t('words.noCollocations')}</p>
                      ) : (
                        <div className={s.CollocationList}>
                          {collocations.map((collocation, index) => (
                            <article key={index} className={s.Collocation}>
                              <div className={s.EntryRow}>
                                <div className={s.EntryMain}>
                                  <strong className={s.EntryTitle}>{collocation.phrase}</strong>
                                  {collocation.meaning && (
                                    <span className={s.EntryText}>{collocation.meaning}</span>
                                  )}
                                </div>
                                <div className={s.EntryActions}>
                                  <Button
                                    variant="ghost"
                                    icon
                                    size="sm"
                                    title={t('common.edit')}
                                    aria-label={t('common.edit')}
                                    onClick={() =>
                                      setCollocationDialog({
                                        index,
                                        value: {
                                          phrase: collocation.phrase,
                                          meaning: collocation.meaning,
                                        },
                                      })
                                    }
                                  >
                                    <Pencil />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    icon
                                    size="sm"
                                    title={t('words.remove')}
                                    aria-label={t('words.remove')}
                                    onClick={() =>
                                      setCollocations((items) =>
                                        items.filter((_, itemIndex) => itemIndex !== index)
                                      )
                                    }
                                  >
                                    <Trash2 />
                                  </Button>
                                </div>
                              </div>
                              <div className={s.ExampleList}>
                                {collocation.examples.map((example, exampleIndex) => (
                                  <div key={exampleIndex} className={s.EntryItem}>
                                    <div className={s.EntryMain}>
                                      <span className={s.ExampleSentence}>{example.sentence}</span>
                                      {example.translation && (
                                        <span className={s.EntryText}>{example.translation}</span>
                                      )}
                                    </div>
                                    <div className={s.EntryActions}>
                                      <Button
                                        variant="ghost"
                                        icon
                                        size="sm"
                                        title={t('common.edit')}
                                        aria-label={t('common.edit')}
                                        onClick={() =>
                                          setExampleDialog({
                                            target: {
                                              type: 'collocation',
                                              collocationIndex: index,
                                            },
                                            index: exampleIndex,
                                            value: { ...example },
                                          })
                                        }
                                      >
                                        <Pencil />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        icon
                                        size="sm"
                                        title={t('words.remove')}
                                        aria-label={t('words.remove')}
                                        onClick={() =>
                                          handleDeleteExample(
                                            { type: 'collocation', collocationIndex: index },
                                            exampleIndex
                                          )
                                        }
                                      >
                                        <Trash2 />
                                      </Button>
                                    </div>
                                  </div>
                                ))}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setExampleDialog({
                                      target: { type: 'collocation', collocationIndex: index },
                                      index: null,
                                      value: { ...EMPTY_EXAMPLE },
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

              {kind === 'phrase' && activeSection === 'examples' && (
                <section className={s.Section}>
                  {examples.length === 0 ? (
                    <p className={s.Muted}>{t('words.noExamples')}</p>
                  ) : (
                    <div className={s.EntryList}>
                      {examples.map((example, index) => (
                        <div key={index} className={s.EntryItem}>
                          <div className={s.EntryMain}>
                            <span className={s.ExampleSentence}>{example.sentence}</span>
                            {example.translation && (
                              <span className={s.EntryText}>{example.translation}</span>
                            )}
                          </div>
                          <div className={s.EntryActions}>
                            <Button
                              variant="ghost"
                              icon
                              size="sm"
                              title={t('common.edit')}
                              aria-label={t('common.edit')}
                              onClick={() =>
                                setExampleDialog({
                                  target: { type: 'content' },
                                  index,
                                  value: { ...example },
                                })
                              }
                            >
                              <Pencil />
                            </Button>
                            <Button
                              variant="ghost"
                              icon
                              size="sm"
                              title={t('words.remove')}
                              aria-label={t('words.remove')}
                              onClick={() => handleDeleteExample({ type: 'content' }, index)}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </div>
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

      <WordInflectionDialog
        open={inflectionDialog !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setInflectionDialog(null)
          }
        }}
        editing={inflectionDialog !== null && inflectionDialog.index !== null}
        value={inflectionDialog?.value ?? EMPTY_INFLECTION}
        onSave={handleSaveInflection}
        onDelete={handleDeleteInflection}
      />

      <WordSenseDialog
        open={senseDialog !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setSenseDialog(null)
          }
        }}
        editing={senseDialog !== null && senseDialog.index !== null}
        value={senseDialog?.value ?? EMPTY_SENSE}
        onSave={handleSaveSense}
      />

      <WordPhraseDialog
        open={phraseDialog !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPhraseDialog(null)
          }
        }}
        editing={phraseDialog !== null && phraseDialog.phraseIndex !== null}
        value={phraseDialog?.value ?? EMPTY_PHRASE}
        onSave={handleSavePhrase}
      />

      <WordCollocationDialog
        open={collocationDialog !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setCollocationDialog(null)
          }
        }}
        editing={collocationDialog !== null && collocationDialog.index !== null}
        value={collocationDialog?.value ?? EMPTY_COLLOCATION}
        onSave={handleSaveCollocation}
      />

      <WordExampleDialog
        open={exampleDialog !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setExampleDialog(null)
          }
        }}
        editing={exampleDialog !== null && exampleDialog.index !== null}
        value={exampleDialog?.value ?? EMPTY_EXAMPLE}
        onSave={handleSaveExample}
      />
    </div>
  )
}

export default WordEditorPage
