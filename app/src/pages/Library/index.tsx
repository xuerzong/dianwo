import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Folder,
  Ellipsis,
  LoaderCircle,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  Waypoints,
} from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/base/Button'
import { CommandSelect, type CommandSelectOption } from '@/components/base/CommandSelect'
import { CollectionDialog } from '@/components/CollectionDialog'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'
import type { Collection, Sentence } from '@/types'
import { formatDate, formatPercent } from '@/utils'
import s from './index.module.less'

const LibraryPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { models, modelsLoading } = useApp()
  const { openSettings } = useSettingsModal()
  const stanzaReady = models?.stanza.available ?? false
  const ttsReady = models?.kokoro.available ?? false
  const collectionParam = searchParams.get('collection')
  const parsedCollection = collectionParam ? Number(collectionParam) : null
  const initialCollectionId =
    parsedCollection !== null && Number.isFinite(parsedCollection) ? parsedCollection : null

  const [sentences, setSentences] = useState<Sentence[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Sentence | null>(null)
  const [collections, setCollections] = useState<Collection[]>([])
  const [activeCollectionId, setActiveCollectionId] = useState<number | null>(initialCollectionId)
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false)
  const [dangerHovered, setDangerHovered] = useState(false)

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
    if (activeCollectionId === null || collections.length === 0) return
    if (!collections.some((collection) => collection.id === activeCollectionId)) {
      setActiveCollectionId(null)
    }
  }, [activeCollectionId, collections])

  const openCreate = useCallback(() => {
    navigate(
      activeCollectionId !== null
        ? `/sentences/new?collection=${activeCollectionId}`
        : '/sentences/new'
    )
  }, [activeCollectionId, navigate])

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

  const visibleSentences =
    activeCollectionId === null
      ? sentences
      : sentences.filter((item) => item.collection_id === activeCollectionId)
  const collectionOptions = useMemo<CommandSelectOption[]>(
    () => [
      { value: 'all', label: `${t('library.collectionAll')} (${sentences.length})` },
      ...collections.map((collection) => ({
        value: String(collection.id),
        label: (
          <span className={s.CollectionOption}>
            <span className={s.CollectionColor} style={{ backgroundColor: collection.color }} />
            <span className={s.CollectionName}>
              {collection.name} ({collection.sentence_count})
            </span>
          </span>
        ),
      })),
    ],
    [collections, sentences.length, t]
  )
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
        <div className={s.ToolbarActions}>
          {activeCollectionId !== null && visibleSentences.length > 0 && (
            <Button
              variant="soft"
              onClick={() =>
                navigate(`/practice/${visibleSentences[0].id}?collection=${activeCollectionId}`)
              }
            >
              <Play size={16} />
              {t('collections.practice')}
            </Button>
          )}
          <Button variant="primary" onClick={openCreate}>
            <Plus size={16} />
            {t('library.newTitle')}
          </Button>
        </div>
      </div>

      <div className={s.CollectionBar}>
        <CommandSelect
          className={s.CollectionFilter}
          value={activeCollectionId === null ? 'all' : String(activeCollectionId)}
          options={collectionOptions}
          onValueChange={(value) => setActiveCollectionId(value === 'all' ? null : Number(value))}
          ariaLabel={t('library.collectionFilter')}
        />
        <Button variant="soft" onClick={() => setCollectionDialogOpen(true)}>
          <Plus size={14} />
          {t('library.collectionNew')}
        </Button>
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
          <Button variant="primary" onClick={openCreate}>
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
                  <DropdownMenu.Root
                    onOpenChange={(open) => {
                      if (open) setDangerHovered(false)
                    }}
                  >
                    <DropdownMenu.Trigger asChild>
                      <Button
                        variant="ghost"
                        icon
                        size="sm"
                        title={t('common.more')}
                        aria-label={`${t('common.more')} ${sentence.text}`}
                        disabled={deletingId === sentence.id}
                      >
                        {deletingId === sentence.id ? (
                          <LoaderCircle size={15} className={s.Spin} />
                        ) : (
                          <Ellipsis size={16} />
                        )}
                      </Button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content className={s.MenuContent} align="end" sideOffset={6}>
                        <DropdownMenu.Item
                          className={s.MenuItem}
                          onSelect={() => navigate(`/sentences/${sentence.id}/edit`)}
                        >
                          <Pencil size={14} />
                          {t('common.edit')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Separator className={s.MenuSeparator} />
                        <DropdownMenu.Item
                          className={`${s.MenuItem} ${s.MenuItemDanger} ${dangerHovered ? s.MenuItemDangerHover : ''}`}
                          onPointerEnter={() => setDangerHovered(true)}
                          onPointerMove={() => setDangerHovered(true)}
                          onPointerLeave={() => setDangerHovered(false)}
                          onFocus={() => setDangerHovered(true)}
                          onBlur={() => setDangerHovered(false)}
                          onSelect={() => setDeleteTarget(sentence)}
                        >
                          <Trash2 size={14} />
                          {t('common.delete')}
                        </DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <CollectionDialog
        open={collectionDialogOpen}
        onOpenChange={setCollectionDialogOpen}
        onSaved={() => loadCollections()}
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
    </div>
  )
}

export default LibraryPage
