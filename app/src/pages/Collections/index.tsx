import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FolderPlus, LoaderCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { api, ApiError } from '@/api/client'
import { Button, Select } from '@dianwo/ui'
import { CollectionDialog } from '@/components/CollectionDialog'
import { ReviewModeDialog } from '@/components/ReviewModeDialog'
import { CollectionFolder } from '@/components/CollectionFolder'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import s from './index.module.less'

type CollectionSort = 'name' | 'created_at' | 'updated_at'

const CollectionsPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const [collections, setCollections] = useState<Collection[]>([])
  const [loading, setLoading] = useState(true)
  const [sortBy, setSortBy] = useState<CollectionSort>('name')
  const [createOpen, setCreateOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Collection | null>(null)
  const [editTarget, setEditTarget] = useState<Collection | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [reviewTarget, setReviewTarget] = useState<Collection | null>(null)

  const loadCollections = useCallback(async () => {
    setLoading(true)
    try {
      const nextCollections = await api.listCollections()
      setCollections(nextCollections)
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : t('collections.loadFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadCollections()
  }, [loadCollections])

  const sortedCollections = useMemo(() => {
    const items = [...collections]
    const compareName = (a: Collection, b: Collection): number =>
      a.name.localeCompare(b.name, 'zh-CN', { sensitivity: 'base' })
    if (sortBy === 'name') {
      items.sort(compareName)
    } else if (sortBy === 'created_at') {
      items.sort(
        (a, b) => b.created_at.localeCompare(a.created_at) || compareName(a, b)
      )
    } else {
      items.sort(
        (a, b) => b.updated_at.localeCompare(a.updated_at) || compareName(a, b)
      )
    }
    return items
  }, [collections, sortBy])

  const handleCreated = (collection: Collection) => {
    setCreateOpen(false)
    toast.success(t('collections.created'), { description: collection.name })
    loadCollections()
  }

  const handleUpdated = (collection: Collection) => {
    setEditTarget(null)
    toast.success(t('collections.updated'), { description: collection.name })
    loadCollections()
  }

  const handlePractice = (collection: Collection) => {
    if (collection.sentence_count === 0 && collection.word_count === 0) {
      toast.error(t('collections.practiceEmpty'), { description: collection.name })
      return
    }
    setReviewTarget(collection)
  }

  const handleDelete = async () => {
    if (!deleteTarget) {
      return
    }
    setDeleting(true)
    try {
      await api.deleteCollection(deleteTarget.id)
      setCollections((previous) => previous.filter((item) => item.id !== deleteTarget.id))
      toast.success(t('collections.deleted'), { description: deleteTarget.name })
      setDeleteTarget(null)
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : t('library.collectionDeleteFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        {!loading && collections.length > 0 && (
          <div className={s.Toolbar}>
            <span className={s.SortLabel}>{t('collections.sort')}</span>
            <Select
              value={sortBy}
              aria-label={t('collections.sort')}
              onChange={(event) => setSortBy(event.target.value as CollectionSort)}
            >
              <option value="name">{t('collections.sortName')}</option>
              <option value="created_at">{t('collections.sortCreatedAt')}</option>
              <option value="updated_at">{t('collections.sortUpdatedAt')}</option>
            </Select>
          </div>
        )}
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <FolderPlus />
          {t('library.collectionNew')}
        </Button>
      </header>

      {loading && (
        <div className={s.Loading}>
          <LoaderCircle className={s.Spin} />
          {t('common.loading')}
        </div>
      )}

      {!loading && collections.length === 0 && (
        <div className={s.Empty}>
          <div className={s.EmptyIcon}>
            <FolderPlus />
          </div>
          <h3>{t('collections.emptyTitle')}</h3>
          <p>{t('collections.emptyDesc')}</p>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <FolderPlus />
            {t('library.collectionNew')}
          </Button>
        </div>
      )}

      {!loading && collections.length > 0 && (
        <div className={s.Grid}>
          {sortedCollections.map((collection) => (
            <CollectionFolder
              key={collection.id}
              collection={collection}
              onOpen={() => navigate(`/collections/${collection.id}`)}
              onPractice={() => handlePractice(collection)}
              onEdit={() => setEditTarget(collection)}
              onDelete={() => setDeleteTarget(collection)}
            />
          ))}
        </div>
      )}

      <ReviewModeDialog
        open={reviewTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReviewTarget(null)
          }
        }}
        collectionId={reviewTarget?.id ?? null}
      />

      <CollectionDialog open={createOpen} onOpenChange={setCreateOpen} onSaved={handleCreated} />

      <CollectionDialog
        open={editTarget !== null}
        collection={editTarget}
        onOpenChange={(open) => {
          if (!open) {
            setEditTarget(null)
          }
        }}
        onSaved={handleUpdated}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('library.collectionDeleteTitle')}
        description={t('library.collectionDeleteConfirm', {
          name: deleteTarget?.name ?? '',
        })}
        confirmLabel={t('common.delete')}
        danger
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}

export default CollectionsPage
