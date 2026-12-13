import type React from 'react'
import { Ellipsis, LoaderCircle, Pencil, Play, Trash2 } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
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
          {t('collections.counts', {
            sentences: collection.sentence_count,
            words: collection.word_count,
          })}
        </span>
        <div className={s.Actions}>
          <Button
            variant="primary"
            size="sm"
            title={t('collections.practice')}
            aria-label={`${t('collections.practice')} ${collection.name}`}
            disabled={
              (collection.sentence_count === 0 && collection.word_count === 0) || practicing
            }
            onClick={onPractice}
          >
            {practicing ? <LoaderCircle size={15} className={s.Spin} /> : <Play size={15} />}
            {t('collections.practiceShort')}
          </Button>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button
                variant="ghost"
                icon
                size="sm"
                title={t('common.more')}
                aria-label={`${t('common.more')} ${collection.name}`}
              >
                <Ellipsis size={16} />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={s.MenuContent} align="end" sideOffset={6}>
                <DropdownMenu.Item className={s.MenuItem} onSelect={onEdit}>
                  <Pencil size={14} />
                  {t('common.edit')}
                </DropdownMenu.Item>
                <DropdownMenu.Separator className={s.MenuSeparator} />
                <DropdownMenu.Item
                  className={`${s.MenuItem} ${s.MenuItemDanger}`}
                  onSelect={onDelete}
                >
                  <Trash2 size={14} />
                  {t('common.delete')}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
    </div>
  )
}
