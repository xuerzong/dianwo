import type React from 'react'
import { FolderIcon } from '../../components/FolderIcon'
import s from './index.module.less'

export interface CollectionFolderData {
  id: string
  name: string
  color: string
}

interface CollectionFolderProps {
  collection: CollectionFolderData
  onOpen: () => void
}

export const CollectionFolder: React.FC<CollectionFolderProps> = ({ collection, onOpen }) => {
  return (
    <div className={s.Wrap}>
      <FolderIcon color={collection.color} label={collection.name} onOpen={onOpen} />
    </div>
  )
}
