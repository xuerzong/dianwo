import type React from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/base/Button'
import Folder from '@/components/Folder'
import { useTranslate } from '@/services/i18n'
import type { Collection } from '@/types'
import s from './index.module.less'

interface CollectionFolderProps {
  collection: Collection
  onOpen: () => void
  onDelete: () => void
}

export const CollectionFolder: React.FC<CollectionFolderProps> = ({
  collection,
  onOpen,
  onDelete,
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
          <Button variant="soft" size="sm" onClick={onOpen}>
            {t('collections.open')}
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
