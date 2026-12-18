import type React from 'react'
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ellipsis, LoaderCircle, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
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
import type { Chunk, Sentence, Word, WordState } from '@/types'
import { cx, formatDate, formatPercent, unitKindLabel } from '@/utils'
import s from './index.module.less'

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

const SentenceDetailPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { id } = useParams<{ id: string }>()
  const sentenceId = Number(id)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const {
    play,
    loading: audioLoading,
    ttsReady,
  } = usePlayText()

  const sentenceQuery = useQuery({
    queryKey: ['sentence', sentenceId],
    queryFn: () => api.getSentence(sentenceId),
    enabled: Number.isFinite(sentenceId),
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
  const loading = sentenceQuery.isLoading
  const error = !Number.isFinite(sentenceId)
    ? t('sentences.notFound')
    : sentenceQuery.isError
      ? t('sentences.loadFailed', {
          message:
            sentenceQuery.error instanceof Error
              ? sentenceQuery.error.message
              : t('common.unknown'),
        })
      : actionError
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
  const collectionPath = sentence?.collection_id
    ? `/collections/${sentence.collection_id}`
    : '/collections'
  const goBack = useGoBack(collectionPath)

  const toggleMutation = useMutation({
    mutationFn: async () => {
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
      queryClient.invalidateQueries({ queryKey: ['sentence', sentenceId] })
      queryClient.invalidateQueries({ queryKey: ['sentences'] })
      queryClient.invalidateQueries({ queryKey: ['collections'] })
      setActionError(null)
    },
    onError: (nextError) => {
      setActionError(
        t(
          sentence?.state === 'unadded' ? 'sentences.addCardFailed' : 'sentences.removeCardFailed',
          {
            message: nextError instanceof Error ? nextError.message : t('common.unknown'),
          }
        )
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteSentence(sentenceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sentences'] })
      queryClient.invalidateQueries({ queryKey: ['collections'] })
      navigate(sentence?.collection_id ? `/collections/${sentence.collection_id}` : '/collections')
    },
    onError: (nextError) => {
      setActionError(
        t('sentences.deleteFailed', {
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

  if (loading) {
    return (
      <div className={s.Loading}>
        <LoaderCircle className={s.Spin} />
      </div>
    )
  }

  if (!sentence) {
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
              <DropdownMenuItem onSelect={() => navigate(`/sentences/${sentence.id}/edit`)}>
                <Pencil />
                {t('common.edit')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => toggleMutation.mutate()}>
                {sentence.state === 'unadded' ? <Plus /> : <X />}
                {sentence.state === 'unadded'
                  ? t('sentences.addToReview')
                  : t('sentences.removeFromReview')}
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
        <div className={s.SentenceLine}>
          <h1>{sentence.text}</h1>
          <PronunciationButton text={sentence.text} />
          <span className={cx(s.State, s[`State_${sentence.state}`])}>
            {stateLabel(sentence.state, t)}
          </span>
        </div>
        {sentence.translation && <p className={s.Translation}>{sentence.translation}</p>}
        <div className={s.HeroMeta}>
          <span>
            {t('sentences.reps')}：{sentence.reps}
          </span>
          <span>
            {t('sentences.lapses')}：{sentence.lapses}
          </span>
          {sentence.due && <span>{t('sentences.dueAt', { value: formatDate(sentence.due) })}</span>}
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
        </div>
        <div className={s.HeroActions}>
          <Button variant="primary" onClick={() => navigate(`/practice/${sentence.id}`)}>
            <Play />
            {t('sentences.practice')}
          </Button>
        </div>
      </section>

      {error && <p className={s.Error}>{error}</p>}

      <section className={s.Section}>
        <h2>{t('sentences.chunks')}</h2>
        {sentence.chunks.length === 0 ? (
          <p className={s.Muted}>{t('sentences.noChunks')}</p>
        ) : (
          <div className={s.Chunks}>
            {sentence.chunks.map((chunk) => {
              const chunkText = chunk.text.trim()
              const hash = textHash(chunkText)
              const wordEntry = wordIndex.get(hash)
              const sentenceEntry = wordEntry ? undefined : sentenceIndex.get(hash)
              const added = wordEntry !== undefined || sentenceEntry !== undefined
              const viewPath = wordEntry
                ? `/words/${wordEntry.id}`
                : sentenceEntry && sentenceEntry.id !== sentence.id
                  ? `/sentences/${sentenceEntry.id}`
                  : null
              return (
                <span key={chunk.index} className={s.ChunkPill}>
                  <span className={s.ChunkRole}>{chunk.role_label}</span>
                  {chunkText ? (
                    <HoverPopover
                      actionLabel={added ? t('card.added') : t('card.addToCard')}
                      done={added}
                      onAction={() => openChunkDraft(chunk)}
                      onView={viewPath ? () => navigate(viewPath) : undefined}
                      onPlay={() => play(chunkText)}
                      playDisabled={!ttsReady}
                      playLoading={audioLoading}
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
        )}
      </section>

      <section className={s.Section}>
        <h2>{t('sentences.units')}</h2>
        {sentence.units.length === 0 ? (
          <p className={s.Muted}>{t('sentences.noUnits')}</p>
        ) : (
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

      <ConfirmDialog
        open={deleteOpen}
        title={t('sentences.deleteTitle')}
        description={t('sentences.deleteConfirm', { text: sentence.text })}
        confirmLabel={t('common.delete')}
        danger
        busy={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  )
}

export default SentenceDetailPage
