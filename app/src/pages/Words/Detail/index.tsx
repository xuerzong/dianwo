import type React from 'react'
import { useMemo, useState } from 'react'
import { ArrowLeft, BookOpen, Ellipsis, LoaderCircle, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { api, wordsApi } from '@/api/client'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@dianwo/ui'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { HoverPopover } from '@/components/HoverPopover'
import { PronunciationButton } from '@/components/PronunciationButton'
import { useGoBack } from '@/hooks/useGoBack'
import { usePlayText } from '@/hooks/usePlayText'
import { textHash } from '@/lib/textHash'
import { useTranslate } from '@/services/i18n'
import type {
  Sentence,
  Word,
  WordCollocation,
  WordDetail,
  WordExample,
  WordInflection,
} from '@/types'
import { cx, formatDate } from '@/utils'
import s from './index.module.less'

const stateLabel = (state: WordDetail['state'], t: ReturnType<typeof useTranslate>): string => {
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

const WordDetailPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const wordId = Number(id)
  const queryClient = useQueryClient()
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const {
    play,
    loading: audioLoading,
    ttsReady,
  } = usePlayText()

  const wordQuery = useQuery({
    queryKey: ['word', wordId],
    queryFn: () => wordsApi.get(wordId),
    enabled: Number.isFinite(wordId),
  })
  const wordsQuery = useQuery({
    queryKey: ['words'],
    queryFn: () => wordsApi.list(),
  })
  const sentencesQuery = useQuery({
    queryKey: ['sentences'],
    queryFn: () => api.listSentences(),
  })

  const word = wordQuery.data ?? null
  const loading = wordQuery.isLoading
  const error = wordQuery.isError
    ? t('words.loadFailed', {
        message: wordQuery.error instanceof Error ? wordQuery.error.message : t('common.unknown'),
      })
    : actionError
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
  const collectionPath = word?.collection_id ? `/collections/${word.collection_id}` : '/collections'
  const goBack = useGoBack(collectionPath)

  const toggleMutation = useMutation({
    mutationFn: async () => {
      if (!word) {
        return
      }
      if (word.state === 'unadded') {
        await wordsApi.addCard(word.id)
      } else {
        await wordsApi.removeCard(word.id)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['word', wordId] })
      queryClient.invalidateQueries({ queryKey: ['words'] })
      setActionError(null)
    },
    onError: (nextError) => {
      setActionError(
        t(word?.state === 'unadded' ? 'words.addCardFailed' : 'words.removeCardFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => wordsApi.remove(wordId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['words'] })
      navigate(word?.collection_id ? `/collections/${word.collection_id}` : '/collections')
    },
    onError: (nextError) => {
      setActionError(
        t('words.deleteFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    },
  })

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

  if (loading) {
    return (
      <div className={s.Loading}>
        <LoaderCircle className={s.Spin} />
      </div>
    )
  }

  if (!word) {
    return (
      <div className={s.Page}>
        <Button variant="ghost" size="sm" onClick={goBack}>
          <ArrowLeft />
          {t('common.back')}
        </Button>
        <p className={s.Error}>{error ?? t('common.unknown')}</p>
      </div>
    )
  }

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <Button variant="ghost" size="sm" onClick={goBack}>
          <ArrowLeft />
          {t('common.back')}
        </Button>
        <div className={s.HeaderActions}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                icon
                size="sm"
                aria-label={t('common.more')}
                disabled={toggleMutation.isPending || deleteMutation.isPending}
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => navigate(`/words/${word.id}/edit`)}>
                <Pencil />
                {t('words.edit')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => toggleMutation.mutate()}>
                {word.state === 'unadded' ? <Plus /> : <X />}
                {word.state === 'unadded' ? t('words.addToReview') : t('words.removeFromReview')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="danger" onSelect={() => setDeleteOpen(true)}>
                <Trash2 />
                {t('common.delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <section className={s.Hero}>
        <div className={s.WordLine}>
          <h1>{word.display}</h1>
          <PronunciationButton text={word.display} />
          {word.kind === 'phrase' && <span className={s.Kind}>{t('words.phraseBadge')}</span>}
          {word.phonetic && <span className={s.Phonetic}>{word.phonetic}</span>}
          <span className={cx(s.State, s[`State_${word.state}`])}>{stateLabel(word.state, t)}</span>
        </div>
        <div className={s.HeroMeta}>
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
        </div>
        <div className={s.HeroActions}>
          <Button variant="primary" onClick={() => navigate(`/spell?word=${word.id}`)}>
            <Play />
            {t('words.practice')}
          </Button>
        </div>
      </section>

      {error && <p className={s.Error}>{error}</p>}

      <section className={s.Section}>
        <h2>{t('words.meaning')}</h2>
        <p className={word.meaning ? s.MeaningText : s.Muted}>
          {word.meaning || t('words.noMeaning')}
        </p>
      </section>

      {word.kind === 'word' ? (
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
                    <span key={`${inflection.label}-${inflection.form}`}>
                      <small>{inflection.label}</small>
                      <HoverPopover
                        actionLabel={added ? t('card.added') : t('card.addToCard')}
                        done={added}
                        onAction={() => openInflectionDraft(inflection)}
                        onView={entry ? () => navigate(`/words/${entry.id}`) : undefined}
                        onPlay={() => play(inflection.form)}
                        playDisabled={!ttsReady}
                        playLoading={audioLoading}
                      >
                        <strong>{inflection.form}</strong>
                      </HoverPopover>
                    </span>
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
                          actionLabel={added ? t('card.added') : t('card.addToCard')}
                          done={added}
                          onAction={() => openPhraseDraft(collocation)}
                          onView={entry ? () => navigate(`/words/${entry.id}`) : undefined}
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
                      {(collocation.examples.length > 0
                        ? collocation.examples
                        : collocation.example
                          ? [
                              {
                                sentence: collocation.example,
                                translation: collocation.example_translation,
                              },
                            ]
                          : []
                      ).map((example, exampleIndex) => {
                        const entry = sentenceIndex.get(textHash(example.sentence))
                        const added = entry !== undefined
                        return (
                          <div key={`${example.sentence}-${exampleIndex}`}>
                            <p className={s.Example}>
                              <HoverPopover
                                actionLabel={added ? t('card.added') : t('card.addToCard')}
                                done={added}
                                onAction={() => openExampleDraft(example)}
                                onView={
                                  entry ? () => navigate(`/sentences/${entry.id}`) : undefined
                                }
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
      ) : (
        <section className={s.Section}>
          <h2>{t('words.examples')}</h2>
          {word.examples.length === 0 ? (
            <p className={s.Muted}>{t('words.notGenerated')}</p>
          ) : (
            <div className={s.Collocations}>
              {word.examples.map((example) => {
                const entry = sentenceIndex.get(textHash(example.sentence))
                const added = entry !== undefined
                return (
                  <article key={example.sentence} className={s.Collocation}>
                    <p className={s.Example}>
                      <HoverPopover
                        actionLabel={added ? t('card.added') : t('card.addToCard')}
                        done={added}
                        onAction={() => openExampleDraft(example)}
                        onView={entry ? () => navigate(`/sentences/${entry.id}`) : undefined}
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
              <span key={`${review.reviewed_at}-${review.rating}`}>
                {ratingLabel(review.rating, t)} · {formatDate(review.reviewed_at)}
              </span>
            ))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title={t('words.deleteTitle')}
        description={t('words.deleteConfirm', { word: word.display })}
        confirmLabel={t('common.delete')}
        danger
        busy={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  )
}

export default WordDetailPage
