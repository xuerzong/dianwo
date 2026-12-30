import type React from 'react'
import { ChevronRight } from 'lucide-react'
import { FolderIcon } from '../../components/FolderIcon'
import s from './index.module.less'

export interface CollectionListItemData {
  id: string
  name: string
  color: string
  sentenceCount: number
  wordCount: number
  updatedAt: string
}

interface CollectionListItemProps {
  collection: CollectionListItemData
  onOpen: () => void
}

const formatDateTimeMinute = (value: string): string => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  const hours = `${date.getHours()}`.padStart(2, '0')
  const minutes = `${date.getMinutes()}`.padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

export const CollectionListItem: React.FC<CollectionListItemProps> = ({ collection, onOpen }) => {
  return (
    <button type="button" className={s.Row} onClick={onOpen} title={collection.name}>
      <FolderIcon
        color={collection.color}
        label={collection.name}
        showLabel={false}
        className={s.Folder}
      />
      <span className={s.Info}>
        <span className={s.Name}>{collection.name}</span>
        <span className={s.MetaRow}>
          <span>{`${collection.wordCount} 个单词/短语 · ${collection.sentenceCount} 个句子`}</span>
          <span className={s.MetaSeparator}>·</span>
          <span>{`更新于 ${formatDateTimeMinute(collection.updatedAt)}`}</span>
        </span>
      </span>
      <ChevronRight className={s.Arrow} />
    </button>
  )
}
