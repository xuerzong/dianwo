import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  FileText,
  Languages,
  LoaderCircle,
  Play,
  Plus,
  Quote,
} from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useNavigate, useParams } from 'react-router-dom'
import { api, wordsApi } from '@/api/client'
import { Button } from '@/components/base/Button'
import { ReviewModeDialog } from '@/components/ReviewModeDialog'
import { useTranslate } from '@/services/i18n'
import type { Collection, Sentence, Word } from '@/types'
import { cx, formatDate } from '@/utils'
import s from './index.module.less'

type CardFilter = 'all' | 'sentence' | 'word' | 'phrase'

const stateLabel = (word: Word, t: ReturnType<typeof useTranslate>): string => {
  if (word.state === 'unadded') return t('words.stateUnadded')
  if (word.state === 'learning') return t('words.stateLearning')
  if (word.state === 'relearning') return t('words.stateRelearning')
  return t('words.stateReview')
}

const CollectionDetailPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const collectionId = Number(id)

  const [collection, setCollection] = useState<Collection | null>(null)
  const [sentences, setSentences] = useState<Sentence[]>([])
  const [words, setWords] = useState<Word[]>([])
  const [filter, setFilter] = useState<CardFilter>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)

  const load = useCallback(async () => {
    if (!Number.isFinite(collectionId)) {
      setLoading(false)
      setError(t('collections.loadFailed', { message: t('common.unknown') }))
      return
    }
    setLoading(true)
    try {
      const [nextCollection, nextSentences, nextWords] = await Promise.all([
        api.getCollection(collectionId),
        api.listSentences(),
        wordsApi.list({ collection_id: collectionId }),
      ])
      setCollection(nextCollection)
      setSentences(nextSentences.filter((sentence) => sentence.collection_id === collectionId))
      setWords(nextWords)
      setError(null)
    } catch (nextError) {
      setError(
        t('collections.loadFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    } finally {
      setLoading(false)
    }
  }, [collectionId, t])

  useEffect(() => {
    void load()
  }, [load])

  const phraseCount = useMemo(() => words.filter((word) => word.kind === 'phrase').length, [words])
  const wordCount = words.length - phraseCount
  const counts: Record<CardFilter, number> = {
    all: sentences.length + words.length,
    sentence: sentences.length,
    word: wordCount,
    phrase: phraseCount,
  }

  const visibleSentences = filter === 'all' || filter === 'sentence' ? sentences : []
  const visibleWords =
    filter === 'all' || filter === 'word' || filter === 'phrase'
      ? words.filter((word) => {
          if (filter === 'all') return true
          return word.kind === filter
        })
      : []

  const filters: Array<{ key: CardFilter; label: string }> = [
    { key: 'all', label: t('collections.all') },
    { key: 'sentence', label: t('collections.sentences') },
    { key: 'word', label: t('collections.words') },
    { key: 'phrase', label: t('collections.phrases') },
  ]

  if (loading) {
    return (
      <div className={s.Loading}>
        <LoaderCircle size={18} className={s.Spin} />
      </div>
    )
  }

  if (!collection) {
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
        <div className={s.HeaderMain}>
          <Button variant="ghost" size="sm" onClick={() => navigate('/collections')}>
            <ArrowLeft size={15} />
            {t('common.back')}
          </Button>
          <span className={s.Dot} style={{ backgroundColor: collection.color }} />
          <div>
            <h1 className={s.Title}>{collection.name}</h1>
            <p className={s.Subtitle}>
              {t('collections.counts', {
                sentences: sentences.length,
                words: words.length,
              })}
            </p>
          </div>
        </div>
        <div className={s.HeaderActions}>
          <Button variant="secondary" size="sm" onClick={() => setReviewOpen(true)}>
            <Play size={15} />
            {t('collections.review')}
          </Button>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button variant="primary" size="sm">
                <Plus size={15} />
                {t('collections.newCard')}
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={s.Menu} align="end" sideOffset={6}>
                <DropdownMenu.Item
                  className={s.MenuItem}
                  onSelect={() => navigate(`/sentences/new?collection=${collection.id}`)}
                >
                  <FileText size={15} />
                  {t('collections.newSentence')}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className={s.MenuItem}
                  onSelect={() => navigate(`/words/new?collection=${collection.id}&kind=word`)}
                >
                  <BookOpen size={15} />
                  {t('collections.newWord')}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className={s.MenuItem}
                  onSelect={() => navigate(`/words/new?collection=${collection.id}&kind=phrase`)}
                >
                  <Quote size={15} />
                  {t('collections.newPhrase')}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>

      {error && <p className={s.Error}>{error}</p>}

      <div className={s.Filters}>
        {filters.map((item) => (
          <button
            key={item.key}
            type="button"
            className={cx(s.Filter, filter === item.key && s.FilterActive)}
            onClick={() => setFilter(item.key)}
          >
            {item.label}
            <span>{counts[item.key]}</span>
          </button>
        ))}
      </div>

      {counts.all === 0 ? (
        <div className={s.Empty}>
          <Languages size={28} />
          <h2>{t('collections.noCards')}</h2>
          <p>{t('collections.noCardsDesc')}</p>
        </div>
      ) : (
        <div className={s.List}>
          {visibleSentences.map((sentence) => (
            <article
              key={`sentence-${sentence.id}`}
              className={s.Row}
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/sentences/${sentence.id}/edit`)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') navigate(`/sentences/${sentence.id}/edit`)
              }}
            >
              <span className={s.Kind}>{t('collections.sentenceBadge')}</span>
              <div className={s.RowMain}>
                <strong className={s.RowTitle}>{sentence.text}</strong>
                <span className={s.RowSub}>
                  {sentence.translation || t('review.noTranslation')}
                </span>
              </div>
              <ChevronRight size={16} className={s.Chevron} />
            </article>
          ))}
          {visibleWords.map((word) => (
            <article
              key={`word-${word.id}`}
              className={s.Row}
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/words/${word.id}`)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') navigate(`/words/${word.id}`)
              }}
            >
              <span className={cx(s.Kind, word.kind === 'phrase' && s.KindPhrase)}>
                {word.kind === 'phrase' ? t('collections.phraseBadge') : t('collections.wordBadge')}
              </span>
              <div className={s.RowMain}>
                <strong className={s.RowTitle}>{word.display}</strong>
                <span className={s.RowSub}>
                  {word.meaning || t('words.noMeaning')}
                  {word.due ? ` · ${formatDate(word.due)}` : ''}
                </span>
              </div>
              <span className={cx(s.State, s[`State_${word.state}`])}>{stateLabel(word, t)}</span>
              <ChevronRight size={16} className={s.Chevron} />
            </article>
          ))}
        </div>
      )}

      <ReviewModeDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        collectionId={collection.id}
      />
    </div>
  )
}

export default CollectionDetailPage
