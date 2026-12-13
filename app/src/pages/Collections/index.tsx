import type React from 'react'
import { useCallback, useEffect, useState } from 'react'
import { FolderPlus, LoaderCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/base/Button'
import { CollectionDialog } from '@/components/CollectionDialog'
import { CollectionFolder } from '@/components/CollectionFolder'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import s from './index.module.less'

const CollectionsPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const [collections, setCollections] = useState<Collection[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Collection | null>(null)
  const [editTarget, setEditTarget] = useState<Collection | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [practicingId, setPracticingId] = useState<number | null>(null)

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

  const handlePractice = async (collection: Collection) => {
    if (collection.sentence_count === 0) {
      toast.error(t('collections.practiceEmpty'), { description: collection.name })
      return
    }

    setPracticingId(collection.id)
    try {
      const list = await api.listSentences()
      const first = list.find((sentence) => sentence.collection_id === collection.id)
      if (!first) {
        toast.error(t('collections.practiceEmpty'), { description: collection.name })
        return
      }
      navigate(`/practice/${first.id}?collection=${collection.id}`)
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : t('collections.practiceFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    } finally {
      setPracticingId(null)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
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
        <div>
          <h1 className={s.Title}>{t('collections.title')}</h1>
          <p className={s.Subtitle}>{t('collections.desc')}</p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <FolderPlus size={16} />
          {t('library.collectionNew')}
        </Button>
      </header>

      {loading && (
        <div className={s.Loading}>
          <LoaderCircle size={20} className={s.Spin} />
          {t('common.loading')}
        </div>
      )}

      {!loading && collections.length === 0 && (
        <div className={s.Empty}>
          <div className={s.EmptyIcon}>
            <FolderPlus size={26} />
          </div>
          <h3>{t('collections.emptyTitle')}</h3>
          <p>{t('collections.emptyDesc')}</p>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <FolderPlus size={16} />
            {t('library.collectionNew')}
          </Button>
        </div>
      )}

      {!loading && collections.length > 0 && (
        <div className={s.Grid}>
          {collections.map((collection) => (
            <CollectionFolder
              key={collection.id}
              collection={collection}
              onOpen={() => navigate(`/library?collection=${collection.id}`)}
              onPractice={() => handlePractice(collection)}
              onEdit={() => setEditTarget(collection)}
              practicing={practicingId === collection.id}
              onDelete={() => setDeleteTarget(collection)}
            />
          ))}
        </div>
      )}

      <CollectionDialog open={createOpen} onOpenChange={setCreateOpen} onSaved={handleCreated} />

      <CollectionDialog
        open={editTarget !== null}
        collection={editTarget}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null)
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
