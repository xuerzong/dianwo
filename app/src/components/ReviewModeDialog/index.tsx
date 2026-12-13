import type React from 'react'
import { useEffect, useState } from 'react'
import { Dialog } from 'radix-ui'
import { Keyboard, Layers, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import { CommandSelect } from '@/components/base/CommandSelect'
import { useDialogZIndex } from '@/hooks/useDialogZIndex'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import s from './index.module.less'

interface ReviewModeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  collectionId?: number | null
}

export const ReviewModeDialog: React.FC<ReviewModeDialogProps> = ({
  open,
  onOpenChange,
  collectionId = null,
}) => {
  const t = useTranslate()
  const navigate = useNavigate()
  const [count, setCount] = useState(20)
  const zIndex = useDialogZIndex(open)
  const [collections, setCollections] = useState<Collection[]>([])
  const [selectedCollection, setSelectedCollection] = useState('all')

  useEffect(() => {
    if (!open || collectionId !== null) return
    let cancelled = false
    api
      .listCollections()
      .then((items) => {
        if (!cancelled) setCollections(items)
      })
      .catch(() => {
        if (!cancelled) setCollections([])
      })
    return () => {
      cancelled = true
    }
  }, [collectionId, open])

  const go = (mode: 'review' | 'spell') => {
    const targetCollection =
      collectionId ?? (selectedCollection === 'all' ? null : Number(selectedCollection))
    const params = new URLSearchParams()
    if (targetCollection) params.set('collection', String(targetCollection))
    params.set('limit', String(count))
    onOpenChange(false)
    navigate(`/${mode}?${params.toString()}`)
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Overlay} style={{ zIndex }} />
        <Dialog.Content className={s.Dialog} style={{ zIndex: zIndex + 1 }}>
          <div className={s.Head}>
            <div>
              <Dialog.Title className={s.Title}>{t('reviewMode.title')}</Dialog.Title>
              <Dialog.Description className={s.Description}>
                {t('reviewMode.desc')}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className={s.Close} aria-label={t('common.close')}>
                <X size={16} />
              </button>
            </Dialog.Close>
          </div>

          {collectionId === null && (
            <div className={s.CollectionRow}>
              <span className={s.CountLabel}>{t('reviewMode.collection')}</span>
              <CommandSelect
                className={s.CollectionSelect}
                value={selectedCollection}
                options={[
                  { value: 'all', label: t('reviewMode.allCollections') },
                  ...collections.map((collection) => ({
                    value: String(collection.id),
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
          </div>

          <div className={s.Options}>
            <button type="button" className={s.Option} onClick={() => go('review')}>
              <span className={s.OptionIcon}>
                <Layers size={20} />
              </span>
              <span className={s.OptionText}>
                <strong>{t('reviewMode.flashcard')}</strong>
                <small>{t('reviewMode.flashcardDesc')}</small>
              </span>
            </button>
            <button type="button" className={s.Option} onClick={() => go('spell')}>
              <span className={s.OptionIcon}>
                <Keyboard size={20} />
              </span>
              <span className={s.OptionText}>
                <strong>{t('reviewMode.spelling')}</strong>
                <small>{t('reviewMode.spellingDesc')}</small>
              </span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
