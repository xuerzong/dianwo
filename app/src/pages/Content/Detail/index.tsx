import type React from 'react'
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, wordsApi } from '@/api/client'
import { Button } from '@dianwo/ui'
import type { BreadcrumbItem } from '@/components/Breadcrumbs'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { DetailPage, type DetailPageAction } from '@/components/DetailPage'
import { HoverPopover } from '@/components/HoverPopover'
import { LabeledPill } from '@/components/LabeledPill'
import { PronunciationButton } from '@/components/PronunciationButton'
import { usePlayText } from '@/hooks/usePlayText'
import { textHash } from '@/lib/textHash'
import { useTranslate } from '@/services/i18n'
import type {
  Chunk,
  Sentence,
  Word,
  WordCollocation,
  WordExample,
  WordInflection,
  WordState,
} from '@/types'
import { cx, formatDate, formatPercent, unitKindLabel } from '@/utils'
import s from './index.module.less'

interface ContentDetailPageProps {
  kind: 'word' | 'sentence'
}

const stateLabel = (state: WordState, t: ReturnType<typeof useTranslate>): string => {
  if (state === 'unadded') {
    return t('words.stateUnadded')
  }
  if (state === 'learning') {
    return t('words.stateLearning')
  }
  if (state === 'relearning') {
    return t('words.stateRelearning')
  }
  return t('words.stateReview')
}

const ratingLabel = (rating: number, t: ReturnType<typeof useTranslate>): string => {
  if (rating === 1) {
    return t('words.again')
  }
  if (rating === 2) {
    return t('words.hard')
  }
  if (rating === 3) {
    return t('words.good')
  }
  return t('words.easy')
}

const errorMessage = (error: unknown, t: ReturnType<typeof useTranslate>): string => {
  if (error instanceof Error) {
    return error.message
  }
  return t('common.unknown')
}

const collocationExamples = (collocation: WordCollocation): WordExample[] => {
  if (collocation.examples.length > 0) {
    return collocation.examples
  }
  if (collocation.example) {
    return [
      {
        sentence: collocation.example,
        translation: collocation.example_translation,
      },
    ]
  }
  return []
}

const ContentDetailPage: React.FC<ContentDetailPageProps> = ({ kind }) => {
  const t = useTranslate()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { id } = useParams<{ id: string }>()
  const itemId = Number(id)
  const isWord = kind === 'word'
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const {
    play,
    loading: audioLoading,
    ttsReady,
  } = usePlayText()

  const wordQuery = useQuery({
    queryKey: ['word', itemId],
    queryFn: () => wordsApi.get(itemId),
    enabled: isWord && Number.isFinite(itemId),
  })
  const sentenceQuery = useQuery({
    queryKey: ['sentence', itemId],
    queryFn: () => api.getSentence(itemId),
    enabled: !isWord && Number.isFinite(itemId),
    retry: false,
  })
  const collectionsQuery = useQuery({
    queryKey: ['collections'],
    queryFn: () => api.listCollections(),
    enabled: !isWord,
  })
  const wordsQuery = useQuery({
    queryKey: ['words'],
    queryFn: () => wordsApi.list(),
  })
  const sentencesQuery = useQuery({
    queryKey: ['sentences'],
    queryFn: () => api.listSentences(),
  })

  const word = isWord ? (wordQuery.data ?? null) : null
  const sentence = isWord ? null : (sentenceQuery.data ?? null)
  const loading = isWord ? wordQuery.isLoading : sentenceQuery.isLoading
  let error = actionError
  if (isWord) {
    if (wordQuery.isError) {
      error = t('words.loadFailed', { message: errorMessage(wordQuery.error, t) })
    }
  } else if (!Number.isFinite(itemId)) {
    error = t('sentences.notFound')
  } else if (sentenceQuery.isError) {
    error = t('sentences.loadFailed', { message: errorMessage(sentenceQuery.error, t) })
  }
  const collection = useMemo(
    () => (collectionsQuery.data ?? []).find((item) => item.id === sentence?.collection_id),
    [collectionsQuery.data, sentence?.collection_id]
  )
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
  const collectionId = word?.collection_id ?? sentence?.collection_id ?? null
  const collectionPath = collectionId ? `/collections/${collectionId}` : '/collections'

  const toggleMutation = useMutation({
    mutationFn: async () => {
      if (word) {
        if (word.state === 'unadded') {
          await wordsApi.addCard(word.id)
        } else {
          await wordsApi.removeCard(word.id)
        }
        return
      }
      if (!sentence) {
        return
      }
      if (sentence.state === 'unadded') {
        await api.addSentenceCard(sentence.id)
      } else {
        await api.removeSentenceCard(sentence.id)
      }
    },
    onSuccess: () => {
      if (isWord) {
        queryClient.invalidateQueries({ queryKey: ['word', itemId] })
        queryClient.invalidateQueries({ queryKey: ['words'] })
      } else {
        queryClient.invalidateQueries({ queryKey: ['sentence', itemId] })
        queryClient.invalidateQueries({ queryKey: ['sentences'] })
        queryClient.invalidateQueries({ queryKey: ['collections'] })
      }
      setActionError(null)
    },
    onError: (nextError) => {
      const message = nextError instanceof Error ? nextError.message : t('common.unknown')
      if (word) {
        setActionError(
          t(word.state === 'unadded' ? 'words.addCardFailed' : 'words.removeCardFailed', {
            message,
          })
        )
      } else if (sentence) {
        setActionError(
          t(
            sentence.state === 'unadded'
              ? 'sentences.addCardFailed'
              : 'sentences.removeCardFailed',
            { message }
          )
        )
      }
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => (isWord ? wordsApi.remove(itemId) : api.deleteSentence(itemId)),
    onSuccess: () => {
      if (isWord) {
        queryClient.invalidateQueries({ queryKey: ['words'] })
      } else {
        queryClient.invalidateQueries({ queryKey: ['sentences'] })
        queryClient.invalidateQueries({ queryKey: ['collections'] })
      }
      navigate(collectionPath)
    },
    onError: (nextError) => {
      setActionError(
        t(isWord ? 'words.deleteFailed' : 'sentences.deleteFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    },
  })

  const openChunkDraft = (chunk: Chunk) => {
    if (!sentence) {
      return
    }
    const text = chunk.text.trim()
    const existing = wordIndex.get(textHash(text))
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
        collectionId: sentence.collection_id,
        addToCard: true,
      },
    })
  }

  const openInflectionDraft = (inflection: WordInflection) => {
    if (!word) {
      return
    }
    const existing = wordIndex.get(textHash(inflection.form))
    if (existing) {
      if (existing.state === 'unadded') {
        navigate(`/words/${existing.id}/edit`, { state: { addToCard: true } })
      }
      return
    }
    navigate('/words/new', {
      state: {
        word: inflection.form,
        kind: 'word',
        meaning: word.meaning ? `${word.meaning}（${inflection.label}）` : inflection.label,
        collectionId: word.collection_id,
        addToCard: true,
      },
    })
  }

  const openPhraseDraft = (collocation: WordCollocation) => {
    if (!word) {
      return
    }
    const existing = wordIndex.get(textHash(collocation.phrase))
    if (existing) {
      if (existing.state === 'unadded') {
        navigate(`/words/${existing.id}/edit`, { state: { addToCard: true } })
      }
      return
    }
    navigate('/words/new', {
      state: {
        word: collocation.phrase,
        kind: 'phrase',
        meaning: collocation.meaning ?? '',
        collectionId: word.collection_id,
        addToCard: true,
      },
    })
  }

  const openExampleDraft = (example: WordExample) => {
    if (!word) {
      return
    }
    const existing = sentenceIndex.get(textHash(example.sentence))
    if (existing) {
      if (existing.state === 'unadded') {
        navigate(`/sentences/${existing.id}/edit`, { state: { addToCard: true } })
      }
      return
    }
    navigate('/sentences/new', {
      state: {
        text: example.sentence,
        translation: example.translation ?? '',
        collectionId: word.collection_id,
        manual: true,
        addToCard: true,
        skipLlm: true,
      },
    })
  }

  const fallbackBreadcrumbs: BreadcrumbItem[] = [
    { label: t('collections.title'), to: '/collections' },
    { label: isWord ? t('collections.words') : t('collections.sentences') },
  ]

  if (!word && !sentence) {
    return (
      <DetailPage loading={loading} found={false} breadcrumbs={fallbackBreadcrumbs} error={error} />
    )
  }

  const breadcrumbs: BreadcrumbItem[] = [{ label: t('collections.title'), to: '/collections' }]
  const collectionName = word ? word.collection_name : (collection?.name ?? null)
  if (collectionName) {
    breadcrumbs.push({
      label: collectionName,
      to: collectionId ? `/collections/${collectionId}` : undefined,
    })
  } else {
    breadcrumbs.push({ label: t('collections.uncategorized') })
  }
  if (word) {
    breadcrumbs.push({ label: word.display })
  } else if (sentence) {
    breadcrumbs.push({ label: sentence.text })
  }

  const cardActionLabel = (added: boolean): string => {
    if (added) {
      return t('card.added')
    }
    return t('card.addToCard')
  }

  const wordViewHandler = (entry: Word | undefined) => {
    if (!entry) {
      return undefined
    }
    return () => navigate(`/words/${entry.id}`)
  }

  const sentenceViewHandler = (entry: Sentence | undefined) => {
    if (!entry) {
      return undefined
    }
    return () => navigate(`/sentences/${entry.id}`)
  }

  const pathViewHandler = (path: string | null) => {
    if (!path) {
      return undefined
    }
    return () => navigate(path)
  }

  const actions: DetailPageAction[] = []
  let titleLine: React.ReactNode = null
  let meta: React.ReactNode = null
  let heroActions: React.ReactNode = null
  let deleteTitle = ''
  let deleteDescription = ''

  if (word) {
    const unadded = word.state === 'unadded'
    deleteTitle = t('words.deleteTitle')
    deleteDescription = t('words.deleteConfirm', { word: word.display })
    actions.push(
      {
        key: 'edit',
        label: t('words.edit'),
        icon: <Pencil />,
        onSelect: () => navigate(`/words/${word.id}/edit`),
      },
      {
        key: 'toggle',
        label: unadded ? t('words.addToReview') : t('words.removeFromReview'),
        icon: unadded ? <Plus /> : <X />,
        onSelect: () => toggleMutation.mutate(),
      },
      {
        key: 'delete',
        label: t('common.delete'),
        icon: <Trash2 />,
        variant: 'danger',
        separatorBefore: true,
        onSelect: () => setDeleteOpen(true),
      }
    )
    titleLine = (
      <>
        <h1 className={s.Title}>{word.display}</h1>
        <PronunciationButton text={word.display} />
        {word.kind === 'phrase' && <span className={s.Kind}>{t('words.phraseBadge')}</span>}
        {word.phonetic && <span className={s.Phonetic}>{word.phonetic}</span>}
        <span className={cx(s.State, s[`State_${word.state}`])}>{stateLabel(word.state, t)}</span>
      </>
    )
    meta = (
      <>
        <span>
          {t('words.reps')}：{word.reps}
        </span>
        <span>
          {t('words.lapses')}：{word.lapses}
        </span>
        {word.due && <span>{t('words.dueAt', { value: formatDate(word.due) })}</span>}
        {word.collection_name && (
          <span>
            {t('words.collectionLabel')}：{word.collection_name}
          </span>
        )}
        {word.generated_at && (
          <span>{t('words.generatedAt', { value: formatDate(word.generated_at) })}</span>
        )}
      </>
    )
    heroActions = (
      <Button variant="primary" onClick={() => navigate(`/spell?word=${word.id}`)}>
        <Play />
        {t('words.practice')}
      </Button>
    )
  } else if (sentence) {
    const unadded = sentence.state === 'unadded'
    deleteTitle = t('sentences.deleteTitle')
    deleteDescription = t('sentences.deleteConfirm', { text: sentence.text })
    actions.push(
      {
        key: 'edit',
        label: t('common.edit'),
        icon: <Pencil />,
        onSelect: () => navigate(`/sentences/${sentence.id}/edit`),
      },
      {
        key: 'toggle',
        label: unadded ? t('sentences.addToReview') : t('sentences.removeFromReview'),
        icon: unadded ? <Plus /> : <X />,
        onSelect: () => toggleMutation.mutate(),
      },
      {
        key: 'delete',
        label: t('common.delete'),
        icon: <Trash2 />,
        variant: 'danger',
        separatorBefore: true,
        onSelect: () => setDeleteOpen(true),
      }
    )
    titleLine = (
      <>
        <h1 className={cx(s.Title, s.SentenceTitle)}>{sentence.text}</h1>
        <PronunciationButton text={sentence.text} />
        <span className={cx(s.State, s[`State_${sentence.state}`])}>
          {stateLabel(sentence.state, t)}
        </span>
      </>
    )
    meta = (
      <>
        <span>
          {t('sentences.reps')}：{sentence.reps}
        </span>
        <span>
          {t('sentences.lapses')}：{sentence.lapses}
        </span>
        {sentence.due && (
          <span>{t('sentences.dueAt', { value: formatDate(sentence.due) })}</span>
        )}
        <span>
          {t('sentences.practiceCount')}：{sentence.practice_count}
        </span>
        {sentence.best_accuracy !== null && (
          <span>
            {t('sentences.bestAccuracy')}：{formatPercent(sentence.best_accuracy)}
          </span>
        )}
        {sentence.last_practiced_at && (
          <span>
            {t('sentences.lastPracticedAt')}：{formatDate(sentence.last_practiced_at)}
          </span>
        )}
        {collection && (
          <span>
            {t('sentences.collectionLabel')}：{collection.name}
          </span>
        )}
      </>
    )
    heroActions = (
      <Button variant="primary" onClick={() => navigate(`/practice/${sentence.id}`)}>
        <Play />
        {t('sentences.practice')}
      </Button>
    )
  }

  return (
    <DetailPage
      breadcrumbs={breadcrumbs}
      error={error}
      actionsDisabled={toggleMutation.isPending || deleteMutation.isPending}
      actions={actions}
      titleLine={titleLine}
      meta={meta}
      heroActions={heroActions}
    >
      {word && (
        <>
          <section className={s.Section}>
            <h2>{t('words.meaning')}</h2>
            <p className={word.meaning ? s.MeaningText : s.Muted}>
              {word.meaning || t('words.noMeaning')}
            </p>
          </section>

          {word.kind === 'word' && (
            <>
              <section className={s.Section}>
                <h2>{t('words.inflections')}</h2>
                {word.inflections.length === 0 ? (
                  <p className={s.Muted}>{t('words.notGenerated')}</p>
                ) : (
                  <div className={s.Inflections}>
                    {word.inflections.map((inflection) => {
                      const entry = wordIndex.get(textHash(inflection.form))
                      const added = entry !== undefined
                      return (
                        <LabeledPill
                          key={`${inflection.label}-${inflection.form}`}
                          label={inflection.label}
                          variant="plain"
                        >
                          <HoverPopover
                            actionLabel={cardActionLabel(added)}
                            done={added}
                            onAction={() => openInflectionDraft(inflection)}
                            onView={wordViewHandler(entry)}
                            onPlay={() => play(inflection.form)}
                            playDisabled={!ttsReady}
                            playLoading={audioLoading}
                          >
                            <strong>{inflection.form}</strong>
                          </HoverPopover>
                        </LabeledPill>
                      )
                    })}
                  </div>
                )}
              </section>

              <section className={s.Section}>
                <h2>{t('words.collocations')}</h2>
                {word.collocations.length === 0 ? (
                  <p className={s.Muted}>{t('words.notGenerated')}</p>
                ) : (
                  <div className={s.Collocations}>
                    {word.collocations.map((collocation) => {
                      const entry = wordIndex.get(textHash(collocation.phrase))
                      const added = entry !== undefined
                      return (
                        <article key={collocation.phrase} className={s.Collocation}>
                          <div className={s.CollocationHead}>
                            <BookOpen />
                            <HoverPopover
                              actionLabel={cardActionLabel(added)}
                              done={added}
                              onAction={() => openPhraseDraft(collocation)}
                              onView={wordViewHandler(entry)}
                              onPlay={() => play(collocation.phrase)}
                              playDisabled={!ttsReady}
                              playLoading={audioLoading}
                            >
                              <strong>{collocation.phrase}</strong>
                            </HoverPopover>
                          </div>
                          {collocation.meaning && (
                            <p className={s.CollocationMeaning}>{collocation.meaning}</p>
                          )}
                          {collocationExamples(collocation).map((example, exampleIndex) => {
                            const entry = sentenceIndex.get(textHash(example.sentence))
                            const added = entry !== undefined
                            return (
                              <div key={`${example.sentence}-${exampleIndex}`}>
                                <p className={s.Example}>
                                  <HoverPopover
                                    actionLabel={cardActionLabel(added)}
                                    done={added}
                                    onAction={() => openExampleDraft(example)}
                                    onView={sentenceViewHandler(entry)}
                                    onPlay={() => play(example.sentence)}
                                    playDisabled={!ttsReady}
                                    playLoading={audioLoading}
                                  >
                                    <span>{example.sentence}</span>
                                  </HoverPopover>
                                </p>
                                {example.translation && (
                                  <p className={s.ExampleTranslation}>{example.translation}</p>
                                )}
                              </div>
                            )
                          })}
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {word.kind === 'phrase' && (
            <section className={s.Section}>
              <h2>{t('words.examples')}</h2>
              {word.examples.length === 0 && (
                <p className={s.Muted}>{t('words.notGenerated')}</p>
              )}
              {word.examples.length > 0 && (
                <div className={s.Collocations}>
                  {word.examples.map((example) => {
                    const entry = sentenceIndex.get(textHash(example.sentence))
                    const added = entry !== undefined
                    return (
                      <article key={example.sentence} className={s.Collocation}>
                        <p className={s.Example}>
                          <HoverPopover
                            actionLabel={cardActionLabel(added)}
                            done={added}
                            onAction={() => openExampleDraft(example)}
                            onView={sentenceViewHandler(entry)}
                            onPlay={() => play(example.sentence)}
                            playDisabled={!ttsReady}
                            playLoading={audioLoading}
                          >
                            <span>{example.sentence}</span>
                          </HoverPopover>
                        </p>
                        {example.translation && (
                          <p className={s.ExampleTranslation}>{example.translation}</p>
                        )}
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {word.reviews.length > 0 && (
            <section className={s.Section}>
              <h2>{t('words.reps')}</h2>
              <div className={s.Reviews}>
                {word.reviews.map((review) => (
                  <span
                    key={`${review.reviewed_at}-${review.rating}`}
                    className={s.Review}
                    data-rating={review.rating}
                  >
                    {ratingLabel(review.rating, t)} · {formatDate(review.reviewed_at)}
                  </span>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {sentence && (
        <>
          <section className={s.Section}>
            <h2>{t('words.meaning')}</h2>
            <p className={sentence.translation ? s.MeaningText : s.Muted}>
              {sentence.translation || t('sentences.noTranslation')}
            </p>
          </section>

          <section className={s.Section}>
            <h2>{t('sentences.chunks')}</h2>
            {sentence.chunks.length === 0 && (
              <p className={s.Muted}>{t('sentences.noChunks')}</p>
            )}
            {sentence.chunks.length > 0 && (
              <div className={s.Chunks}>
                {sentence.chunks.map((chunk) => {
                  const chunkText = chunk.text.trim()
                  const hash = textHash(chunkText)
                  const wordEntry = wordIndex.get(hash)
                  const sentenceEntry = wordEntry ? undefined : sentenceIndex.get(hash)
                  const added = wordEntry !== undefined || sentenceEntry !== undefined
                  let viewPath: string | null = null
                  if (wordEntry) {
                    viewPath = `/words/${wordEntry.id}`
                  } else if (sentenceEntry && sentenceEntry.id !== sentence.id) {
                    viewPath = `/sentences/${sentenceEntry.id}`
                  }
                  let content: React.ReactNode = chunk.text
                  if (chunkText) {
                    content = (
                      <HoverPopover
                        actionLabel={cardActionLabel(added)}
                        done={added}
                        onAction={() => openChunkDraft(chunk)}
                        onView={pathViewHandler(viewPath)}
                        onPlay={() => play(chunkText)}
                        playDisabled={!ttsReady}
                        playLoading={audioLoading}
                      >
                        <span>{chunk.text}</span>
                      </HoverPopover>
                    )
                  }
                  return (
                    <LabeledPill key={chunk.index} label={chunk.role_label}>
                      {content}
                    </LabeledPill>
                  )
                })}
              </div>
            )}
          </section>

          <section className={s.Section}>
            <h2>{t('sentences.units')}</h2>
            {sentence.units.length === 0 && (
              <p className={s.Muted}>{t('sentences.noUnits')}</p>
            )}
            {sentence.units.length > 0 && (
              <ol className={s.UnitList}>
                {sentence.units.map((unit) => (
                  <li key={unit.index} className={s.UnitItem}>
                    <span className={s.UnitIndex}>{unit.index + 1}</span>
                    <span className={s.UnitKind}>{unitKindLabel(unit.kind)}</span>
                    <span className={s.UnitText}>{unit.text}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title={deleteTitle}
        description={deleteDescription}
        confirmLabel={t('common.delete')}
        danger
        busy={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteOpen(false)}
      />
    </DetailPage>
  )
}

export default ContentDetailPage
