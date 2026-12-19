import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  ChevronRight,
  EllipsisVertical,
  FileText,
  Languages,
  LoaderCircle,
  Pencil,
  Play,
  Plus,
  Quote,
  Trash2,
} from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, ApiError, contentsApi } from '@/api/client'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Select,
} from '@dianwo/ui'
import { Breadcrumbs } from '@/components/Breadcrumbs'
import { CollectionDialog } from '@/components/CollectionDialog'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ReviewModeDialog } from '@/components/ReviewModeDialog'
import { useTranslate } from '@/services/i18n'
import type { Collection, Content } from '@/types'
import { cx, formatDate } from '@/utils'
import { parseContent } from '@/utils/content'
import s from './index.module.less'

type CardFilter = 'all' | 'sentence' | 'word' | 'phrase'

const PAGE_SIZE = 20

const stateLabel = (state: string, t: ReturnType<typeof useTranslate>): string => {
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

const CollectionDetailPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const collectionId = Number(id)

  const [collection, setCollection] = useState<Collection | null>(null)
  const [contents, setContents] = useState<Content[]>([])
  const [filter, setFilter] = useState<CardFilter>('all')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    if (!Number.isFinite(collectionId)) {
      setLoading(false)
      setError(t('collections.loadFailed', { message: t('common.unknown') }))
      return
    }
    setLoading(true)
    setVisibleCount(PAGE_SIZE)
    try {
      const [nextCollection, nextContents] = await Promise.all([
        api.getCollection(collectionId),
        contentsApi.list({ collection_id: collectionId }),
      ])
      setCollection(nextCollection)
      setContents(nextContents)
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
    load()
  }, [load])

  const sentenceCount = useMemo(
    () => contents.filter((content) => content.kind === 'sentence').length,
    [contents]
  )
  const phraseCount = useMemo(
    () => contents.filter((content) => content.kind === 'phrase').length,
    [contents]
  )
  const wordCount = useMemo(
    () => contents.filter((content) => content.kind === 'word').length,
    [contents]
  )
  const counts: Record<CardFilter, number> = {
    all: contents.length,
    sentence: sentenceCount,
    word: wordCount,
    phrase: phraseCount,
  }

  const items = useMemo(() => {
    if (filter === 'all') {
      return contents
    }
    return contents.filter((content) => content.kind === filter)
  }, [contents, filter])
  const visibleItems = items.slice(0, visibleCount)
  const hasMore = visibleCount < items.length

  const handleDelete = async () => {
    if (!collection) {
      return
    }
    setDeleting(true)
    try {
      await api.deleteCollection(collection.id)
      toast.success(t('collections.deleted'))
      setDeleteOpen(false)
      navigate('/collections')
    } catch (nextError) {
      toast.error(
        t('library.collectionDeleteFailed', {
          message:
            nextError instanceof ApiError
              ? nextError.message
              : nextError instanceof Error
                ? nextError.message
                : t('common.unknown'),
        })
      )
    } finally {
      setDeleting(false)
    }
  }

  const filters: Array<{ key: CardFilter; label: string }> = [
    { key: 'all', label: t('collections.all') },
    { key: 'sentence', label: t('collections.sentences') },
    { key: 'word', label: t('collections.words') },
    { key: 'phrase', label: t('collections.phrases') },
  ]

  if (loading) {
    return (
      <div className={s.Loading}>
        <LoaderCircle className={s.Spin} />
      </div>
    )
  }

  if (!collection) {
    return (
      <div className={s.Page}>
        <header className={s.Header}>
          <div className={s.HeaderMain}>
            <Breadcrumbs items={[{ label: t('collections.title'), to: '/collections' }]} />
          </div>
        </header>
        <p className={s.Error}>{error ?? t('common.unknown')}</p>
      </div>
    )
  }

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <div className={s.HeaderMain}>
          <Breadcrumbs
            items={[
              { label: t('collections.title'), to: '/collections' },
              {
                label: collection.name,
                prefix: <span className={s.Dot} style={{ backgroundColor: collection.color }} />,
              },
            ]}
          />
          <p className={s.Subtitle}>
            {t('collections.counts', {
              sentences: sentenceCount,
              words: contents.length - sentenceCount,
            })}
          </p>
        </div>
        <div className={s.HeaderActions}>
          <Button variant="secondary" size="sm" onClick={() => setReviewOpen(true)}>
            <Play />
            {t('collections.review')}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="primary" size="sm">
                <Plus />
                {t('collections.newCard')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => navigate(`/sentences/new?collection=${collection.id}`)}
              >
                <FileText />
                {t('collections.newSentence')}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => navigate(`/words/new?collection=${collection.id}&kind=word`)}
              >
                <BookOpen />
                {t('collections.newWord')}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => navigate(`/words/new?collection=${collection.id}&kind=phrase`)}
              >
                <Quote />
                {t('collections.newPhrase')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                size="sm"
                aria-label={t('common.more')}
                title={t('common.more')}
              >
                <EllipsisVertical />
                {t('common.more')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                <Pencil />
                {t('common.edit')}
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

      {error && <p className={s.Error}>{error}</p>}

      <div className={s.Filters}>
        <Select
          value={filter}
          aria-label={t('common.select')}
          onChange={(event) => {
            setFilter(event.target.value as CardFilter)
            setVisibleCount(PAGE_SIZE)
          }}
        >
          {filters.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label} ({counts[item.key]})
            </option>
          ))}
        </Select>
      </div>

      {items.length === 0 ? (
        <div className={s.Empty}>
          <Languages />
          <h2>{t('collections.noCards')}</h2>
          <p>{t('collections.noCardsDesc')}</p>
        </div>
      ) : (
        <div className={s.List}>
          {visibleItems.map((content) => {
            if (content.kind === 'sentence') {
              return (
                <article
                  key={`sentence-${content.id}`}
                  className={s.Row}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`/contents/${content.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      navigate(`/contents/${content.id}`)
                    }
                  }}
                >
                  <span className={cx(s.Kind, s.KindSentence)}>
                    {t('collections.sentenceBadge')}
                  </span>
                  <div className={s.RowMain}>
                    <strong className={s.RowTitle}>{content.text}</strong>
                    <span className={s.RowSub}>
                      {content.translation || t('review.noTranslation')}
                    </span>
                  </div>
                  <ChevronRight className={s.Chevron} />
                </article>
              )
            }
            const parsed = parseContent(content)
            return (
              <article
                key={`content-${content.id}`}
                className={s.Row}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/contents/${content.id}`)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    navigate(`/contents/${content.id}`)
                  }
                }}
              >
                <span
                  className={cx(
                    s.Kind,
                    content.kind === 'phrase' ? s.KindPhrase : s.KindWord
                  )}
                >
                  {content.kind === 'phrase'
                    ? t('collections.phraseBadge')
                    : t('collections.wordBadge')}
                </span>
                <div className={s.RowMain}>
                  <strong className={s.RowTitle}>{content.text}</strong>
                  <span className={s.RowSub}>
                    {content.translation || t('words.noMeaning')}
                    {parsed.card.due ? ` · ${formatDate(parsed.card.due)}` : ''}
                  </span>
                </div>
                <span className={cx(s.State, s[`State_${parsed.card.state}`])}>
                  {stateLabel(parsed.card.state, t)}
                </span>
                <ChevronRight className={s.Chevron} />
              </article>
            )
          })}
        </div>
      )}

      {hasMore && (
        <div className={s.LoadMore}>
          <Button
            variant="secondary"
            onClick={() => {
              setVisibleCount((count) => count + PAGE_SIZE)
            }}
          >
            {t('collections.loadMore')}
          </Button>
        </div>
      )}

      <ReviewModeDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        collectionId={collection.id}
      />

      <CollectionDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        collection={collection}
        onSaved={(saved) => {
          setCollection(saved)
          toast.success(t('common.saveSuccess'))
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={t('library.collectionDeleteTitle')}
        description={t('library.collectionDeleteConfirm', { name: collection.name })}
        confirmLabel={t('common.delete')}
        danger
        busy={deleting}
        onConfirm={() => handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  )
}

export default CollectionDetailPage
