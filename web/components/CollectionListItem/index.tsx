'use client'

import type React from 'react'
import Link from 'next/link'
import { FolderIcon } from '@dianwo/ui'
import { LuChevronRight } from 'react-icons/lu'
import type { CommunityCollection } from '@/services/community'
import styles from './index.module.less'

interface CollectionListItemProps {
  collection: CommunityCollection
  showVisibility?: boolean
}

const formatDate = (value: string): string => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

const formatCount = (value: number): string => {
  if (value >= 10000) {
    return `${(value / 10000).toFixed(1)} 万`
  }
  return String(value)
}

export const CollectionListItem: React.FC<CollectionListItemProps> = ({
  collection,
  showVisibility = false,
}) => {
  const isPublic = collection.visibility === 'public'

  return (
    <Link
      href={`/resources/${encodeURIComponent(collection.id)}`}
      className={styles.Row}
      aria-label={`查看集合 ${collection.name}`}
    >
      <FolderIcon
        color={collection.color}
        label={collection.name}
        showLabel={false}
        className={styles.Folder}
      />
      <div className={styles.Info}>
        <div className={styles.TitleRow}>
          <h3 className={styles.Name}>{collection.name}</h3>
          {showVisibility && (
            <span className={styles.Badge} data-visibility={collection.visibility}>
              {isPublic ? '公开' : '私有'}
            </span>
          )}
        </div>
        <div className={styles.MetaRow}>
          <span>{formatCount(collection.word_count)} 个单词/短语</span>
          <span className={styles.MetaSeparator}>·</span>
          <span>{formatCount(collection.sentence_count)} 个句子</span>
          <span className={styles.MetaSeparator}>·</span>
          <span>更新于 {formatDate(collection.updated_at)}</span>
        </div>
      </div>
      <LuChevronRight className={styles.RowArrow} />
    </Link>
  )
}
