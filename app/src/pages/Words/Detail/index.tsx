import type React from 'react'
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, BookOpen, Ellipsis, LoaderCircle, Pencil, Plus, Trash2, X } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useNavigate, useParams } from 'react-router-dom'
import { api, wordsApi } from '@/api/client'
import { Button } from '@/components/base/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { HoverPopover } from '@/components/HoverPopover'
import { useTranslate } from '@/services/i18n'
import { toast } from 'sonner'
import type { WordCollocation, WordDetail, WordExample, WordInflection } from '@/types'
import { cx, formatDate } from '@/utils'
import s from './index.module.less'

const stateLabel = (state: WordDetail['state'], t: ReturnType<typeof useTranslate>): string => {
  if (state === 'unadded') return t('words.stateUnadded')
  if (state === 'learning') return t('words.stateLearning')
  if (state === 'relearning') return t('words.stateRelearning')
  return t('words.stateReview')
}

const ratingLabel = (rating: number, t: ReturnType<typeof useTranslate>): string => {
  if (rating === 1) return t('words.again')
  if (rating === 2) return t('words.hard')
  if (rating === 3) return t('words.good')
  return t('words.easy')
}

const WordDetailPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const wordId = Number(id)
  const [word, setWord] = useState<WordDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [addedExamples, setAddedExamples] = useState<Set<string>>(new Set())
  const [addedCollocations, setAddedCollocations] = useState<Set<string>>(new Set())
  const [loadingExample, setLoadingExample] = useState<string | null>(null)
  const [loadingCollocation, setLoadingCollocation] = useState<string | null>(null)
  const [addedInflections, setAddedInflections] = useState<Set<string>>(new Set())
  const [loadingInflection, setLoadingInflection] = useState<string | null>(null)
  const [pendingInflection, setPendingInflection] = useState<WordInflection | null>(null)
  const [pendingCollocation, setPendingCollocation] = useState<WordCollocation | null>(null)
  const [pendingExample, setPendingExample] = useState<WordExample | null>(null)

  const load = useCallback(async () => {
    if (!Number.isFinite(wordId)) return
    setLoading(true)
    try {
      const next = await wordsApi.get(wordId)
      setWord(next)
      setError(null)
    } catch (nextError) {
      setError(
        t('words.loadFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    } finally {
      setLoading(false)
    }
  }, [t, wordId])

  useEffect(() => {
    void load()
  }, [load])

  const toggleCard = async () => {
    if (!word) return
    setBusy(true)
    try {
      if (word.state === 'unadded') await wordsApi.addCard(word.id)
      else await wordsApi.removeCard(word.id)
      await load()
    } catch (nextError) {
      setError(
        t(word.state === 'unadded' ? 'words.addCardFailed' : 'words.removeCardFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    } finally {
      setBusy(false)
    }
  }

  const addInflectionCard = async (inflection: WordInflection) => {
    if (!word) return
    const text = inflection.form.trim()
    if (!text) return
    setLoadingInflection(text)
    try {
      const candidates = await wordsApi.list({ query: text })
      let form =
        candidates.find((item) => item.display.toLowerCase() === text.toLowerCase()) ?? null
      if (!form) {
        form = await wordsApi.create({
          word: text,
          kind: 'word',
          meaning: word.meaning ? `${word.meaning}（${inflection.label}）` : inflection.label,
          collection_id: word.collection_id,
        })
      }
      await wordsApi.addCard(form.id)
      setAddedInflections((previous) => new Set(previous).add(text))
      toast.success(t('card.addedToast'))
    } catch (error) {
      toast.error(
        t('card.addFailed', {
          message: error instanceof Error ? error.message : t('common.unknown'),
        })
      )
    } finally {
      setLoadingInflection(null)
    }
  }

  const addCollocationCard = async (collocation: WordCollocation) => {
    if (!word) return
    const text = collocation.phrase.trim()
    if (!text) return
    setLoadingCollocation(text)
    try {
      const candidates = await wordsApi.list({ query: text })
      let phrase =
        candidates.find((item) => item.display.toLowerCase() === text.toLowerCase()) ?? null
      if (!phrase) {
        phrase = await wordsApi.create({
          word: text,
          kind: 'phrase',
          meaning: collocation.meaning ?? null,
          collection_id: word.collection_id,
        })
      }
      await wordsApi.addCard(phrase.id)
      setAddedCollocations((previous) => new Set(previous).add(text))
      toast.success(t('card.addedToast'))
    } catch (error) {
      toast.error(
        t('card.addFailed', {
          message: error instanceof Error ? error.message : t('common.unknown'),
        })
      )
    } finally {
      setLoadingCollocation(null)
    }
  }

  const addExampleCard = async (example: WordExample) => {
    if (!word) return
    const text = example.sentence.trim()
    if (!text) return
    setLoadingExample(text)
    try {
      const sentences = await api.listSentences()
      const existing = sentences.find((sentence) => sentence.text.trim() === text)
      const sentence =
        existing ??
        (await api.createSentence({
          text,
          translation: example.translation ?? null,
          collection_id: word.collection_id,
          chunks: [text],
        }))
      await api.addSentenceCard(sentence.id)
      setAddedExamples((previous) => new Set(previous).add(text))
      toast.success(t('card.addedToast'))
    } catch (error) {
      toast.error(
        t('card.addFailed', {
          message: error instanceof Error ? error.message : t('common.unknown'),
        })
      )
    } finally {
      setLoadingExample(null)
    }
  }

  const remove = async () => {
    if (!word) return
    setBusy(true)
    try {
      await wordsApi.remove(word.id)
      navigate(word.collection_id ? `/collections/${word.collection_id}` : '/collections')
    } catch (nextError) {
      setError(
        t('words.deleteFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className={s.Loading}>
        <LoaderCircle size={18} className={s.Spin} />
      </div>
    )
  }

  if (!word) {
    return (
      <div className={s.Page}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/collections')}>
          <ArrowLeft size={15} />
          {t('common.back')}
        </Button>
        <p className={s.Error}>{error ?? t('common.unknown')}</p>
      </div>
    )
  }

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/collections')}>
          <ArrowLeft size={15} />
          {t('common.back')}
        </Button>
        <div className={s.HeaderActions}>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button variant="ghost" icon size="sm" aria-label={t('common.more')} disabled={busy}>
                <Ellipsis size={18} />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={s.MenuContent} align="end" sideOffset={6}>
                <DropdownMenu.Item
                  className={s.MenuItem}
                  onSelect={() => navigate(`/words/${word.id}/edit`)}
                >
                  <Pencil size={14} />
                  {t('words.edit')}
                </DropdownMenu.Item>
                <DropdownMenu.Item className={s.MenuItem} onSelect={() => void toggleCard()}>
                  {word.state === 'unadded' ? <Plus size={14} /> : <X size={14} />}
                  {word.state === 'unadded' ? t('words.addToReview') : t('words.removeFromReview')}
                </DropdownMenu.Item>
                <DropdownMenu.Separator className={s.MenuSeparator} />
                <DropdownMenu.Item
                  className={cx(s.MenuItem, s.MenuItemDanger)}
                  onSelect={() => setDeleteOpen(true)}
                >
                  <Trash2 size={14} />
                  {t('common.delete')}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>

      <section className={s.Hero}>
        <div className={s.WordLine}>
          <h1>{word.display}</h1>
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
                  const text = inflection.form.trim()
                  const added = addedInflections.has(text)
                  return (
                    <span key={`${inflection.label}-${inflection.form}`}>
                      <small>{inflection.label}</small>
                      <HoverPopover
                        actionLabel={added ? t('card.added') : t('card.addToCard')}
                        done={added}
                        loading={loadingInflection === text}
                        onAction={() => setPendingInflection(inflection)}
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
                  const text = collocation.phrase.trim()
                  const added = addedCollocations.has(text)
                  return (
                    <article key={collocation.phrase} className={s.Collocation}>
                      <div className={s.CollocationHead}>
                        <BookOpen size={15} />
                        <HoverPopover
                          actionLabel={added ? t('card.added') : t('card.addToCard')}
                          done={added}
                          loading={loadingCollocation === text}
                          onAction={() => setPendingCollocation(collocation)}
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
                        const sentenceText = example.sentence.trim()
                        const sentenceAdded = addedExamples.has(sentenceText)
                        return (
                          <div key={`${example.sentence}-${exampleIndex}`}>
                            <p className={s.Example}>
                              <HoverPopover
                                actionLabel={sentenceAdded ? t('card.added') : t('card.addToCard')}
                                done={sentenceAdded}
                                loading={loadingExample === sentenceText}
                                onAction={() => setPendingExample(example)}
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
                const text = example.sentence.trim()
                const added = addedExamples.has(text)
                return (
                  <article key={example.sentence} className={s.Collocation}>
                    <p className={s.Example}>
                      <HoverPopover
                        actionLabel={added ? t('card.added') : t('card.addToCard')}
                        done={added}
                        loading={loadingExample === text}
                        onAction={() => setPendingExample(example)}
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
        open={pendingInflection !== null || pendingCollocation !== null || pendingExample !== null}
        title={t('card.confirmAddTitle')}
        description={t('card.confirmAddDesc', {
          text:
            pendingInflection?.form ?? pendingCollocation?.phrase ?? pendingExample?.sentence ?? '',
        })}
        confirmLabel={t('card.confirmAdd')}
        busy={loadingInflection !== null || loadingCollocation !== null || loadingExample !== null}
        onCancel={() => {
          setPendingInflection(null)
          setPendingCollocation(null)
          setPendingExample(null)
        }}
        onConfirm={() => {
          const run = async () => {
            if (pendingInflection) await addInflectionCard(pendingInflection)
            else if (pendingCollocation) await addCollocationCard(pendingCollocation)
            else if (pendingExample) await addExampleCard(pendingExample)
            setPendingInflection(null)
            setPendingCollocation(null)
            setPendingExample(null)
          }
          void run()
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={t('words.deleteTitle')}
        description={t('words.deleteConfirm', { word: word.display })}
        confirmLabel={t('common.delete')}
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  )
}

export default WordDetailPage
