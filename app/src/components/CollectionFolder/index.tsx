import type React from 'react'
import { FolderIcon } from '@/components/FolderIcon'
import type { Collection } from '@/types'
import s from './index.module.less'

interface CollectionFolderProps {
  collection: Collection
  onOpen: () => void
}

export const CollectionFolder: React.FC<CollectionFolderProps> = ({ collection, onOpen }) => {
  return (
    <div className={s.Wrap}>
      <FolderIcon color={collection.color} label={collection.name} onOpen={onOpen} />
    </div>
  )
}
