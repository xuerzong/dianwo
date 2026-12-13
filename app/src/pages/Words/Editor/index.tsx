import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, AlertCircle, LoaderCircle, Plus, Save, Sparkles, Trash2 } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, wordsApi } from '@/api/client'
import { Button } from '@/components/base/Button'
import { CommandSelect } from '@/components/base/CommandSelect'
import { Field } from '@/components/base/Field'
import { Input } from '@/components/base/Input'
import { Textarea } from '@/components/base/Textarea'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'
import type {
  Collection,
  SentenceLLMConfig,
  WordCollocation,
  WordExample,
  WordGenerateOptions,
  WordInflection,
  WordKind,
} from '@/types'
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
}

const WordEditorPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const isEditing = id !== undefined
  const wordId = Number(id)
  const collectionParam = Number(searchParams.get('collection'))
  const defaultCollectionId =
    Number.isFinite(collectionParam) && collectionParam > 0 ? String(collectionParam) : ''
  const kindParam: WordKind = searchParams.get('kind') === 'phrase' ? 'phrase' : 'word'
  const { settings } = useApp()
  const { openSettings } = useSettingsModal()

  const [word, setWord] = useState('')
  const [phonetic, setPhonetic] = useState('')
  const [meaning, setMeaning] = useState('')
  const [kind, setKind] = useState<WordKind>(kindParam)
  const [inflections, setInflections] = useState<WordInflection[]>([])
  const [collocations, setCollocations] = useState<WordCollocation[]>([])
  const [examples, setExamples] = useState<WordExample[]>([])
  const [generateOptions, setGenerateOptions] =
    useState<WordGenerateOptions>(DEFAULT_GENERATE_OPTIONS)
  const [collections, setCollections] = useState<Collection[]>([])
  const [collectionId, setCollectionId] = useState(defaultCollectionId)
  const [loading, setLoading] = useState(isEditing)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const llm = useMemo<SentenceLLMConfig | null>(() => {
    const base_url = settings.llmBaseUrl.trim()
    const api_key = settings.llmApiKey.trim()
    const model = settings.llmModel.trim()
    return base_url && api_key && model ? { base_url, api_key, model } : null
  }, [settings.llmApiKey, settings.llmBaseUrl, settings.llmModel])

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
    if (!isEditing) {
      setLoading(false)
      return
    }
    if (!Number.isFinite(wordId)) {
      setLoading(false)
      setLoadError(t('words.loadFailed', { message: t('common.unknown') }))
      return
    }

    let cancelled = false
    setLoading(true)
    setLoadError(null)
    wordsApi
      .get(wordId)
      .then((next) => {
        if (cancelled) return
        setWord(next.display)
        setPhonetic(next.phonetic ?? '')
        setMeaning(next.meaning ?? '')
        setKind(next.kind)
        setInflections(next.inflections)
        setCollocations(next.collocations.map(normalizeCollocation))
        setExamples(next.examples)
        setCollectionId(next.collection_id ? String(next.collection_id) : '')
        setLoading(false)
      })
      .catch((nextError) => {
        if (cancelled) return
        setLoadError(
          t('words.loadFailed', {
            message: nextError instanceof Error ? nextError.message : t('common.unknown'),
          })
        )
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isEditing, t, wordId])

  const goBack = useCallback(() => {
    if (isEditing && Number.isFinite(wordId)) {
      navigate(`/words/${wordId}`)
      return
    }
    navigate(collectionId ? `/collections/${collectionId}` : '/collections')
  }, [isEditing, navigate, wordId])

  const generate = async () => {
    const target = word.trim()
    if (!target) {
      setError(t('words.needWord'))
      return
    }
    if (!llm) {
      setError(t('words.llmRequired'))
      return
    }
    setGenerating(true)
    try {
      const details = await wordsApi.preview({
        word: target,
        llm,
        kind,
        options: generateOptions,
      })
      setPhonetic(details.phonetic ?? '')
      setMeaning(details.meaning ?? '')
      setInflections(details.inflections)
      setCollocations(details.collocations.map(normalizeCollocation))
      setExamples(details.examples ?? [])
      setError(null)
    } catch (nextError) {
      setError(
        t('words.generateFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    } finally {
      setGenerating(false)
    }
  }

  const save = async () => {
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

    setSaving(true)
    setError(null)
    try {
      if (isEditing) {
        await wordsApi.update(wordId, {
          phonetic: phonetic.trim() || null,
          meaning: meaning.trim() || null,
          inflections: cleanedInflections,
          collocations: cleanedCollocations,
          examples: cleanedExamples,
          collection_id: collectionId ? Number(collectionId) : null,
        })
        navigate(`/words/${wordId}`)
        return
      }
      const created = await wordsApi.create({
        word: target,
        phonetic: phonetic.trim() || null,
        meaning: meaning.trim() || null,
        inflections: cleanedInflections,
        collocations: cleanedCollocations,
        examples: cleanedExamples,
        kind,
        collection_id: collectionId ? Number(collectionId) : null,
      })
      if (collectionId) {
        navigate(`/collections/${collectionId}`)
      } else {
        navigate(`/words/${created.id}`)
      }
    } catch (nextError) {
      setError(
        t(isEditing ? 'words.saveFailed' : 'words.addFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    } finally {
      setSaving(false)
    }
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

  const updateOptions = (patch: Partial<WordGenerateOptions>) => {
    setGenerateOptions((options) => ({ ...options, ...patch }))
  }

  const updateExample = (index: number, patch: Partial<WordExample>) => {
    setExamples((items) =>
      items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
    )
  }

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <Button variant="ghost" size="sm" onClick={goBack}>
          <ArrowLeft size={15} />
          {t('common.back')}
        </Button>
        <h1 className={s.Title}>
          {isEditing
            ? kind === 'phrase'
              ? t('words.editPhraseTitle')
              : t('words.editTitle')
            : kind === 'phrase'
              ? t('words.newPhraseTitle')
              : t('words.newTitle')}
        </h1>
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

              <div className={s.GenerateOptions}>
                <span className={s.GenerateOptionsTitle}>{t('words.generateOptions')}</span>
                <div className={s.ToggleGrid}>
                  {kind === 'word' && (
                    <>
                      <label className={s.Toggle}>
                        <input
                          type="checkbox"
                          checked={generateOptions.phonetic}
                          onChange={(event) => updateOptions({ phonetic: event.target.checked })}
                        />
                        {t('words.optPhonetic')}
                      </label>
                      <label className={s.Toggle}>
                        <input
                          type="checkbox"
                          checked={generateOptions.inflections}
                          onChange={(event) => updateOptions({ inflections: event.target.checked })}
                        />
                        {t('words.optInflections')}
                      </label>
                      <label className={s.Toggle}>
                        <input
                          type="checkbox"
                          checked={generateOptions.collocations}
                          onChange={(event) =>
                            updateOptions({ collocations: event.target.checked })
                          }
                        />
                        {t('words.optCollocations')}
                      </label>
                      {generateOptions.collocations && (
                        <label className={s.Toggle}>
                          <input
                            type="checkbox"
                            checked={generateOptions.collocation_examples}
                            onChange={(event) =>
                              updateOptions({ collocation_examples: event.target.checked })
                            }
                          />
                          {t('words.optCollocationExamples')}
                        </label>
                      )}
                    </>
                  )}
                  <label className={s.Toggle}>
                    <input
                      type="checkbox"
                      checked={generateOptions.meaning}
                      onChange={(event) => updateOptions({ meaning: event.target.checked })}
                    />
                    {t('words.optMeaning')}
                  </label>
                  {kind === 'phrase' && (
                    <label className={s.Toggle}>
                      <input
                        type="checkbox"
                        checked={generateOptions.examples}
                        onChange={(event) => updateOptions({ examples: event.target.checked })}
                      />
                      {t('words.optExamples')}
                    </label>
                  )}
                </div>

                {kind === 'word' && generateOptions.collocations && (
                  <label className={s.OptionSlider}>
                    <span>
                      {t('words.collocationLimit')}
                      <strong>{generateOptions.collocation_limit}</strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={1}
                      value={generateOptions.collocation_limit}
                      className={s.Slider}
                      onChange={(event) =>
                        updateOptions({ collocation_limit: Number(event.target.value) })
                      }
                    />
                  </label>
                )}
                {kind === 'word' &&
                  generateOptions.collocations &&
                  generateOptions.collocation_examples && (
                    <label className={s.OptionSlider}>
                      <span>
                        {t('words.examplesPerCollocation')}
                        <strong>{generateOptions.examples_per_collocation}</strong>
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={3}
                        step={1}
                        value={generateOptions.examples_per_collocation}
                        className={s.Slider}
                        onChange={(event) =>
                          updateOptions({
                            examples_per_collocation: Number(event.target.value),
                          })
                        }
                      />
                    </label>
                  )}
                {kind === 'phrase' && generateOptions.examples && (
                  <label className={s.OptionSlider}>
                    <span>
                      {t('words.exampleLimit')}
                      <strong>{generateOptions.example_limit}</strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={6}
                      step={1}
                      value={generateOptions.example_limit}
                      className={s.Slider}
                      onChange={(event) =>
                        updateOptions({ example_limit: Number(event.target.value) })
                      }
                    />
                  </label>
                )}
              </div>

              <div className={s.GenerateRow}>
                <Button
                  variant="soft"
                  size="sm"
                  loading={generating}
                  disabled={!llm || !word.trim()}
                  onClick={() => void generate()}
                >
                  <Sparkles size={14} />
                  {generating
                    ? t('words.generating')
                    : isEditing
                      ? t('words.generate')
                      : t('words.generateNew')}
                </Button>
                {!llm && (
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
                <CommandSelect
                  id="word-editor-collection"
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

              {kind === 'word' && (
                <>
                  <section className={s.Section}>
                    <div className={s.SectionHead}>
                      <h2>{t('words.inflections')}</h2>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setInflections((items) => [...items, { label: '', form: '' }])
                        }
                      >
                        <Plus size={14} />
                        {t('words.addInflection')}
                      </Button>
                    </div>
                    {inflections.length === 0 ? (
                      <p className={s.Muted}>{t('words.noInflections')}</p>
                    ) : (
                      <div className={s.InflectionList}>
                        {inflections.map((inflection, index) => (
                          <div key={index} className={s.InflectionRow}>
                            <Input
                              value={inflection.label}
                              maxLength={40}
                              placeholder={t('words.inflectionLabel')}
                              aria-label={t('words.inflectionLabel')}
                              onChange={(event) =>
                                updateInflection(index, { label: event.target.value })
                              }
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
                              <Trash2 size={15} />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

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
                        <Plus size={14} />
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
                                <Trash2 size={15} />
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
                                    <Trash2 size={15} />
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
                                <Plus size={14} />
                                {t('words.addCollocationExample')}
                              </Button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}

              {kind === 'phrase' && (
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
                      <Plus size={14} />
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
                              <Trash2 size={15} />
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
                  <AlertCircle size={15} />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <footer className={s.Footer}>
              <Button variant="ghost" disabled={saving} onClick={goBack}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="primary"
                loading={saving}
                disabled={!word.trim()}
                onClick={() => void save()}
              >
                {!saving && <Save size={15} />}
                {saving ? t('words.saving') : isEditing ? t('words.saveChanges') : t('words.save')}
              </Button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}

export default WordEditorPage
