import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Folder,
  LoaderCircle,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  Waypoints,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/base/Button'
import { CollectionDialog } from '@/components/CollectionDialog'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CreateSentenceDialog } from '@/components/CreateSentenceDialog'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'
import type { Collection, Sentence } from '@/types'
import { cx, formatDate, formatPercent } from '@/utils'
import s from './index.module.less'

const LibraryPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { models, modelsLoading } = useApp()
  const { openSettings } = useSettingsModal()
  const stanzaReady = models?.stanza.available ?? false
  const ttsReady = models?.kokoro.available ?? false

  const [sentences, setSentences] = useState<Sentence[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Sentence | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [savedHint, setSavedHint] = useState(false)
  const [collections, setCollections] = useState<Collection[]>([])
  const [activeCollectionId, setActiveCollectionId] = useState<number | null>(null)
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false)
  const [collectionDeleteTarget, setCollectionDeleteTarget] = useState<Collection | null>(null)
  const [deletingCollection, setDeletingCollection] = useState(false)
  const [editTarget, setEditTarget] = useState<Sentence | null>(null)

  const loadCollections = useCallback(async () => {
    try {
      setCollections(await api.listCollections())
    } catch {
      // Collection loading is best-effort; the sentence list still works.
    }
  }, [])

  const loadSentences = useCallback(async () => {
    setListLoading(true)
    try {
      const next = await api.listSentences()
      setSentences(next)
      setListError(null)
    } catch (error) {
      setListError(
        error instanceof ApiError
          ? error.message
          : t('library.loadFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    } finally {
      setListLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadSentences()
  }, [loadSentences])

  useEffect(() => {
    loadCollections()
  }, [loadCollections])

  useEffect(() => {
    if (!savedHint) return
    const timer = window.setTimeout(() => setSavedHint(false), 2200)
    return () => window.clearTimeout(timer)
  }, [savedHint])

  const handleDelete = async (sentence: Sentence) => {
    setDeletingId(sentence.id)
    try {
      await api.deleteSentence(sentence.id)
      setSentences((previous) => previous.filter((item) => item.id !== sentence.id))
      setDeleteTarget(null)
      loadCollections()
    } catch (error) {
      setDeleteTarget(null)
      setListError(
        error instanceof ApiError
          ? error.message
          : t('library.deleteFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    } finally {
      setDeletingId(null)
    }
  }

  const handleCreated = (sentence: Sentence, startPractice: boolean) => {
    setSentences((previous) => [sentence, ...previous])
    setSavedHint(true)
    loadCollections()
    if (activeCollectionId !== null && sentence.collection_id !== activeCollectionId) {
      setActiveCollectionId(sentence.collection_id)
    }
    if (startPractice) {
      navigate(`/practice/${sentence.id}`)
    }
  }

  const handleUpdated = (sentence: Sentence) => {
    setSentences((previous) => previous.map((item) => (item.id === sentence.id ? sentence : item)))
    setSavedHint(true)
    setEditTarget(null)
    loadCollections()
  }

  const handleDeleteCollection = async (collection: Collection) => {
    setDeletingCollection(true)
    try {
      await api.deleteCollection(collection.id)
      setCollections((previous) => previous.filter((item) => item.id !== collection.id))
      setSentences((previous) =>
        previous.map((item) =>
          item.collection_id === collection.id ? { ...item, collection_id: null } : item
        )
      )
      if (activeCollectionId === collection.id) setActiveCollectionId(null)
      setCollectionDeleteTarget(null)
    } catch (error) {
      setCollectionDeleteTarget(null)
      setListError(
        error instanceof ApiError
          ? error.message
          : t('library.collectionDeleteFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    } finally {
      setDeletingCollection(false)
    }
  }

  const visibleSentences =
    activeCollectionId === null
      ? sentences
      : sentences.filter((item) => item.collection_id === activeCollectionId)
  const collectionNames = useMemo(
    () => new Map(collections.map((collection) => [collection.id, collection.name])),
    [collections]
  )
  const totalPractice = visibleSentences.reduce((sum, item) => sum + item.practice_count, 0)
  const showSetupBanner = !modelsLoading && (!stanzaReady || !ttsReady)

  return (
    <div className={s.Page}>
      <div className={s.Toolbar}>
        <div className={s.ToolbarMeta}>
          <span className={s.Count}>
            {t('library.listCount', { count: visibleSentences.length })}
          </span>
          <span className={s.CountHint}>
            {t('library.practiceCount', { count: totalPractice })}
          </span>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus size={16} />
          {t('library.newTitle')}
        </Button>
      </div>

      <div className={s.CollectionBar}>
        <button
          type="button"
          className={cx(s.CollectionChip, activeCollectionId === null && s.CollectionChipActive)}
          onClick={() => setActiveCollectionId(null)}
        >
          <Folder size={12} />
          {t('library.collectionAll')}
          <span className={s.CollectionCount}>{sentences.length}</span>
        </button>

        {collections.map((collection) => (
          <span
            key={collection.id}
            className={cx(
              s.CollectionChip,
              activeCollectionId === collection.id && s.CollectionChipActive
            )}
          >
            <button
              type="button"
              className={s.CollectionSelect}
              onClick={() => setActiveCollectionId(collection.id)}
            >
              <Folder size={12} />
              {collection.name}
              <span className={s.CollectionCount}>{collection.sentence_count}</span>
            </button>
            <button
              type="button"
              className={s.CollectionDelete}
              title={t('common.delete')}
              aria-label={`${t('common.delete')} ${collection.name}`}
              onClick={() => setCollectionDeleteTarget(collection)}
            >
              <X size={12} />
            </button>
          </span>
        ))}

        <button
          type="button"
          className={cx(s.CollectionChip, s.CollectionAdd)}
          onClick={() => setCollectionDialogOpen(true)}
        >
          <Plus size={12} />
          {t('library.collectionNew')}
        </button>
      </div>

      {showSetupBanner && (
        <section className={s.Banner}>
          <div className={s.BannerIcon}>
            <AlertCircle size={18} />
          </div>
          <div className={s.BannerBody}>
            {!stanzaReady && <p>{t('library.stanzaMissingBanner')}</p>}
            {!ttsReady && <p>{t('library.ttsMissingBanner')}</p>}
          </div>
          <Button variant="soft" size="sm" onClick={() => openSettings('models')}>
            {t('library.goModels')}
          </Button>
        </section>
      )}

      {listError && (
        <div className={s.Banner}>
          <div className={s.BannerIcon}>
            <AlertCircle size={18} />
          </div>
          <div className={s.BannerBody}>
            <p>{listError}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={loadSentences}>
            {t('common.retry')}
          </Button>
        </div>
      )}

      {savedHint && (
        <p className={s.SuccessText}>
          <CheckCircle2 size={14} />
          {t('library.savedHint')}
        </p>
      )}

      {listLoading && (
        <div className={s.SkeletonList}>
          {[0, 1, 2].map((item) => (
            <div key={item} className={s.SkeletonCard} />
          ))}
        </div>
      )}

      {!listLoading && visibleSentences.length === 0 && (
        <div className={s.Empty}>
          <div className={s.EmptyIcon}>
            <BookOpen size={26} strokeWidth={1.6} />
          </div>
          <h3>
            {activeCollectionId !== null
              ? t('library.collectionEmptyTitle')
              : t('library.emptyTitle')}
          </h3>
          <p>
            {activeCollectionId !== null
              ? t('library.collectionEmptyDesc')
              : t('library.emptyDesc')}
          </p>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} />
            {t('library.newTitle')}
          </Button>
        </div>
      )}

      {!listLoading && visibleSentences.length > 0 && (
        <div className={s.CardList}>
          {visibleSentences.map((sentence) => (
            <article key={sentence.id} className={s.SentenceCard}>
              <div className={s.SentenceTop}>
                <div className={s.SentenceMain}>
                  <p className={s.SentenceText}>{sentence.text}</p>
                  {sentence.translation && <p className={s.Translation}>{sentence.translation}</p>}
                  <div className={s.ChunkList}>
                    {sentence.chunks.slice(0, 4).map((chunk) => (
                      <span key={chunk.index} className={s.ChunkPill}>
                        <span>{chunk.text}</span>
                        {chunk.translation && (
                          <span className={s.ChunkTrans}>{chunk.translation}</span>
                        )}
                      </span>
                    ))}
                    {sentence.chunks.length > 4 && (
                      <span className={cx(s.ChunkPill, s.ChunkMore)}>
                        {t('library.moreChunks', {
                          count: sentence.chunks.length - 4,
                        })}
                      </span>
                    )}
                  </div>
                  <div className={s.Stats}>
                    {sentence.collection_id !== null &&
                      collectionNames.get(sentence.collection_id) && (
                        <span>
                          <Folder size={13} />
                          {collectionNames.get(sentence.collection_id)}
                        </span>
                      )}
                    <span>
                      <Waypoints size={13} />
                      {t('library.chunks', { count: sentence.chunks.length })}
                    </span>
                    <span>
                      <Play size={13} />
                      {t('library.steps', { count: sentence.units.length })}
                    </span>
                    <span>
                      <CheckCircle2 size={13} />
                      {t('library.practiceCount', {
                        count: sentence.practice_count,
                      })}
                    </span>
                    <span>
                      <Sparkles size={13} />
                      {t('library.bestAccuracy', {
                        value: formatPercent(sentence.best_accuracy),
                      })}
                    </span>
                    <span>
                      <Volume2 size={13} />
                      {sentence.last_practiced_at
                        ? t('library.lastPracticed', {
                            value: formatDate(sentence.last_practiced_at),
                          })
                        : t('library.neverPracticed')}
                    </span>
                  </div>
                </div>

                <div className={s.CardActions}>
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={() => navigate(`/practice/${sentence.id}`)}
                  >
                    <Play size={14} />
                    {t('library.practice')}
                  </Button>
                  <Button
                    variant="ghost"
                    icon
                    size="sm"
                    title={t('common.edit')}
                    onClick={() => setEditTarget(sentence)}
                  >
                    <Pencil size={15} />
                  </Button>
                  <Button
                    variant="ghost"
                    icon
                    size="sm"
                    title={t('common.delete')}
                    disabled={deletingId === sentence.id}
                    onClick={() => setDeleteTarget(sentence)}
                  >
                    {deletingId === sentence.id ? (
                      <LoaderCircle size={15} className={s.Spin} />
                    ) : (
                      <Trash2 size={15} />
                    )}
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <CreateSentenceDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={handleCreated}
        defaultCollectionId={activeCollectionId}
      />

      <CreateSentenceDialog
        open={editTarget !== null}
        sentence={editTarget}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setEditTarget(null)
        }}
        onUpdated={handleUpdated}
      />

      <CollectionDialog
        open={collectionDialogOpen}
        onOpenChange={setCollectionDialogOpen}
        onCreated={() => loadCollections()}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('library.deleteTitle')}
        description={t('library.deleteConfirm')}
        confirmLabel={t('common.delete')}
        danger
        busy={deletingId !== null}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget)
        }}
      />

      <ConfirmDialog
        open={collectionDeleteTarget !== null}
        title={t('library.collectionDeleteTitle')}
        description={t('library.collectionDeleteConfirm', {
          name: collectionDeleteTarget?.name ?? '',
        })}
        confirmLabel={t('common.delete')}
        danger
        busy={deletingCollection}
        onCancel={() => setCollectionDeleteTarget(null)}
        onConfirm={() => {
          if (collectionDeleteTarget) handleDeleteCollection(collectionDeleteTarget)
        }}
      />
    </div>
  )
}

export default LibraryPage
