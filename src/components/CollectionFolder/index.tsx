import type React from 'react'
import { LoaderCircle, Pencil, Play, Trash2 } from 'lucide-react'
import { Button } from '@/components/base/Button'
import Folder from '@/components/Folder'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import s from './index.module.less'

interface CollectionFolderProps {
  collection: Collection
  onOpen: () => void
  onPractice: () => void
  onEdit: () => void
  onDelete: () => void
  practicing?: boolean
}

export const CollectionFolder: React.FC<CollectionFolderProps> = ({
  collection,
  onOpen,
  onPractice,
  onEdit,
  onDelete,
  practicing = false,
}) => {
  const t = useTranslate()

  return (
    <div className={s.Wrap}>
      <Folder color={collection.color} label={collection.name} size="lg" onOpen={onOpen} />

      <div className={s.Meta}>
        <span className={s.Count}>
          {t('library.listCount', { count: collection.sentence_count })}
        </span>
        <div className={s.Actions}>
          <Button
            variant="primary"
            size="sm"
            title={t('collections.practice')}
            aria-label={`${t('collections.practice')} ${collection.name}`}
            disabled={collection.sentence_count === 0 || practicing}
            onClick={onPractice}
          >
            {practicing ? <LoaderCircle size={15} className={s.Spin} /> : <Play size={15} />}
            {t('collections.practiceShort')}
          </Button>
          <Button
            variant="ghost"
            icon
            size="sm"
            title={t('common.edit')}
            aria-label={`${t('common.edit')} ${collection.name}`}
            onClick={onEdit}
          >
            <Pencil size={15} />
          </Button>
          <Button
            variant="ghost"
            icon
            size="sm"
            title={t('common.delete')}
            aria-label={`${t('common.delete')} ${collection.name}`}
            onClick={onDelete}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      </div>
    </div>
  )
}
