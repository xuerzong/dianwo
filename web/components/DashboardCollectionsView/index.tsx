'use client'

import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'nextjs-toploader/app'
import { FolderPlus, LayoutGrid, List } from 'lucide-react'
import { Button, Select } from '@dianwo.co/ui'
import {
  CollectionFolder,
  CollectionListItem,
  type CollectionListItemData,
} from '@dianwo.co/ui/views'
import { CollectionCreateDialog } from '@/components/CollectionCreateDialog'
import type { AppCollectionResponseData } from '@/lib/schemas'
import styles from './index.module.less'

type CollectionSort = 'name' | 'createdAt' | 'updatedAt'
type CollectionViewMode = 'card' | 'list'

interface DashboardCollectionsViewProps {
  initialCollections: AppCollectionResponseData[]
}

const VIEW_MODE_STORAGE_KEY = 'dianwo.collections.viewMode'

const toListItemData = (collection: AppCollectionResponseData): CollectionListItemData => {
  return {
    id: collection.id,
    name: collection.name,
    color: collection.color,
    sentenceCount: collection.sentence_count,
    wordCount: collection.word_count,
    updatedAt: collection.updated_at,
  }
}

export const DashboardCollectionsView: React.FC<DashboardCollectionsViewProps> = ({
  initialCollections,
}) => {
  const router = useRouter()
  const [collections, setCollections] = useState<AppCollectionResponseData[]>(initialCollections)
  const [sortBy, setSortBy] = useState<CollectionSort>('name')
  const [viewMode, setViewMode] = useState<CollectionViewMode>('card')
  const [createOpen, setCreateOpen] = useState(false)

  useEffect(() => {
    setCollections(initialCollections)
  }, [initialCollections])

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY)
      if (stored === 'card' || stored === 'list') {
        setViewMode(stored)
      }
    } catch {
      // Ignore storage access errors.
    }
  }, [])

  const handleViewModeChange = (mode: CollectionViewMode) => {
    setViewMode(mode)
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
    } catch {
      // Ignore storage access errors.
    }
  }

  const sortedCollections = useMemo(() => {
    const items = [...collections]
    const compareName = (a: AppCollectionResponseData, b: AppCollectionResponseData): number => {
      return a.name.localeCompare(b.name, 'zh-CN', { sensitivity: 'base' })
    }
    if (sortBy === 'name') {
      items.sort(compareName)
    } else if (sortBy === 'createdAt') {
      items.sort((a, b) => {
        return b.created_at.localeCompare(a.created_at) || compareName(a, b)
      })
    } else {
      items.sort((a, b) => {
        return b.updated_at.localeCompare(a.updated_at) || compareName(a, b)
      })
    }
    return items
  }, [collections, sortBy])

  const openCollection = (collection: AppCollectionResponseData) => {
    router.push(`/collections/${encodeURIComponent(collection.id)}`)
  }

  return (
    <div className={styles.Page}>
      <header className={styles.Header}>
        {collections.length > 0 && (
          <div className={styles.Toolbar}>
            <span className={styles.SortLabel}>排序方式</span>
            <Select
              value={sortBy}
              aria-label="排序方式"
              onChange={(event) => setSortBy(event.target.value as CollectionSort)}
            >
              <option value="name">名称</option>
              <option value="createdAt">添加时间</option>
              <option value="updatedAt">更新时间</option>
            </Select>
            <div className={styles.ViewToggle} role="group" aria-label="显示方式">
              <button
                type="button"
                className={styles.ViewButton}
                data-active={viewMode !== 'list' ? 'true' : undefined}
                aria-label="卡片布局"
                aria-pressed={viewMode !== 'list'}
                title="卡片布局"
                onClick={() => handleViewModeChange('card')}
              >
                <LayoutGrid className={styles.ViewIcon} />
              </button>
              <button
                type="button"
                className={styles.ViewButton}
                data-active={viewMode === 'list' ? 'true' : undefined}
                aria-label="列表布局"
                aria-pressed={viewMode === 'list'}
                title="列表布局"
                onClick={() => handleViewModeChange('list')}
              >
                <List className={styles.ViewIcon} />
              </button>
            </div>
          </div>
        )}
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <FolderPlus className={styles.ButtonIcon} />
          新建集合
        </Button>
      </header>

      {collections.length === 0 && (
        <div className={styles.Empty}>
          <div className={styles.EmptyIcon}>
            <svg
              width="320"
              height="240"
              viewBox="0 0 320 240"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M160 188C211.362 188 253 184.866 253 181C253 177.134 211.362 174 160 174C108.638 174 67 177.134 67 181C67 184.866 108.638 188 160 188Z"
                fill="#DBEAFE"
              />
              <path
                d="M77 76C77 70 80 66.6667 86 66L125 62C129.667 61.6 133.333 63.2667 136 67L142 74C143.333 76 145.667 76.8333 149 76.5L218 70C223.333 69.5333 226 72.2 226 78L228 153C228.2 158.333 225.533 161.333 220 162L94 177C86.6667 177.933 82.6667 174.933 82 168L77 76Z"
                fill="#60A5FA"
              />
              <path
                d="M83 102C83 98.6667 85 96.8333 89 96.5L218 83.5C220.667 83.1667 222.067 84.6667 222.2 88L224 148L236 96L231 160C230.333 164 228 166.333 224 167L97 181C91 181.667 87.6667 179 87 173L83 102Z"
                fill="#1D4ED8"
              />
              <path
                d="M91 118C91.8667 113.2 94.8667 110.533 100 110L242 94C247.333 93.4 249.5 95.7333 248.5 101L236 162C235.133 166.667 232.133 169.267 227 169.8L96 184C90.3333 184.667 87.6667 182.167 88 176.5C88.1333 174.833 88.3 173 88.5 171L91 118Z"
                fill="#2563EB"
              />
              <path
                d="M100.5 111.5L241.6 95.7"
                strokeWidth="1.6"
                strokeLinecap="round"
                stroke="#60A5FA"
              />
              <path
                d="M231 44C232 50 233 51 238 52C233 53 232 54 231 60C230 54 229 53 224 52C229 51 230 50 231 44Z"
                fill="#60A5FA"
              />
              <path
                d="M245 59C245.6 62.4 246.5 63.3 250 64C246.5 64.7 245.6 65.6 245 69C244.3 65.6 243.5 64.7 240 64C243.5 63.3 244.3 62.4 245 59Z"
                fill="#60A5FA"
              />
            </svg>
          </div>
          <h3>还没有集合</h3>
          <p>新建一个集合，把句子和单词按主题归类。</p>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <FolderPlus className={styles.ButtonIcon} />
            新建集合
          </Button>
        </div>
      )}

      {collections.length > 0 && viewMode === 'list' && (
        <div className={styles.List}>
          {sortedCollections.map((collection) => {
            return (
              <CollectionListItem
                key={collection.id}
                collection={toListItemData(collection)}
                onOpen={() => openCollection(collection)}
              />
            )
          })}
        </div>
      )}

      {collections.length > 0 && viewMode !== 'list' && (
        <div className={styles.Grid}>
          {sortedCollections.map((collection) => {
            return (
              <CollectionFolder
                key={collection.id}
                collection={toListItemData(collection)}
                onOpen={() => openCollection(collection)}
              />
            )
          })}
        </div>
      )}

      <CollectionCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          setCreateOpen(false)
        }}
      />
    </div>
  )
}
