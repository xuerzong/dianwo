import type React from 'react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Keyboard, Layers } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api, contentsApi } from '@/api/client'
import {
  CommandSelect,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Spinner,
} from '@dianwo.co/ui'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

interface ReviewModeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  collectionId?: string | null
}

export const ReviewModeDialog: React.FC<ReviewModeDialogProps> = ({
  open,
  onOpenChange,
  collectionId = null,
}) => {
  const t = useTranslate()
  const navigate = useNavigate()
  const [count, setCount] = useState(20)
  const [selectedCollection, setSelectedCollection] = useState('all')
  const collectionsQuery = useQuery({
    queryKey: ['collections'],
    queryFn: () => api.listCollections(),
    enabled: open && collectionId === null,
  })
  const collections = collectionsQuery.data ?? []
  const collectionsLoading = open && collectionId === null && collectionsQuery.isPending
  const targetCollection =
    collectionId ?? (selectedCollection === 'all' ? null : selectedCollection)
  const queueCountQuery = useQuery({
    queryKey: ['review-queue-count', targetCollection],
    queryFn: () => contentsApi.queueCount({ collectionId: targetCollection }),
    enabled: open,
  })
  const availableCount = queueCountQuery.data ?? 0
  const availableLoading = open && queueCountQuery.isPending

  const go = (mode: 'review' | 'spell') => {
    const params = new URLSearchParams()
    if (targetCollection) {
      params.set('collection', String(targetCollection))
    }
    params.set('limit', String(count))
    onOpenChange(false)
    navigate(`/${mode}?${params.toString()}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <div>
            <DialogTitle>{t('reviewMode.title')}</DialogTitle>
            <DialogDescription>{t('reviewMode.desc')}</DialogDescription>
          </div>
          <DialogClose aria-label={t('common.close')} />
        </DialogHeader>

        {collectionId === null && (
          <div className={s.CollectionRow}>
            <span className={s.CountLabel}>{t('reviewMode.collection')}</span>
            {collectionsLoading ? (
              <Spinner className={s.Spin} />
            ) : (
              <CommandSelect
                className={s.CollectionSelect}
                value={selectedCollection}
                options={[
                  { value: 'all', label: t('reviewMode.allCollections') },
                  ...collections.map((collection) => ({
                    value: collection.id,
                    label: (
                      <span className={s.CollectionOption}>
                        <span
                          className={s.CollectionDot}
                          style={{ backgroundColor: collection.color }}
                        />
                        {collection.name}
                      </span>
                    ),
                  })),
                ]}
                onValueChange={setSelectedCollection}
                ariaLabel={t('reviewMode.collection')}
              />
            )}
          </div>
        )}

        <div className={s.CountRow}>
          <div className={s.CountHead}>
            <span className={s.CountLabel}>{t('reviewMode.count')}</span>
            <span className={s.CountValue}>{t('reviewMode.countValue', { count })}</span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            step={5}
            value={count}
            className={s.Slider}
            aria-label={t('reviewMode.count')}
            onChange={(event) => setCount(Number(event.target.value))}
          />
          <div className={s.AvailableRow}>
            <span>{t('reviewMode.available')}</span>
            {availableLoading ? (
              <Spinner className={s.Spin} />
            ) : (
              <strong>{t('reviewMode.availableValue', { count: availableCount })}</strong>
            )}
          </div>
        </div>

        <div className={s.Options}>
          <button type="button" className={s.Option} onClick={() => go('review')}>
            <span className={s.OptionIcon}>
              <Layers />
            </span>
            <span className={s.OptionText}>
              <strong>{t('reviewMode.flashcard')}</strong>
              <small>{t('reviewMode.flashcardDesc')}</small>
            </span>
          </button>
          <button type="button" className={s.Option} onClick={() => go('spell')}>
            <span className={s.OptionIcon}>
              <Keyboard />
            </span>
            <span className={s.OptionText}>
              <strong>{t('reviewMode.spelling')}</strong>
              <small>{t('reviewMode.spellingDesc')}</small>
            </span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
