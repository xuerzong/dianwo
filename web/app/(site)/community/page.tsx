'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Checkbox, FolderIcon } from '@dianwo/ui'
import { LuArrowLeft, LuArrowRight, LuBookOpen, LuFileText, LuSearch } from 'react-icons/lu'
import {
  fetchCommunityCollections,
  fetchCommunityContents,
  type CommunityCollection,
  type CommunityContent,
  type CommunityContentKind,
} from '@/services/community'
import { ContentDetailDialog } from '@/components/ContentDetailDialog'
import styles from './page.module.less'

const pageSize = 12

const CONTENT_KINDS: CommunityContentKind[] = ['word', 'phrase', 'sentence']

const KIND_LABELS: Record<CommunityContentKind, string> = {
  word: '单词',
  phrase: '短语',
  sentence: '句子',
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

const CommunityPage: React.FC = () => {
  const [selectedCollection, setSelectedCollection] = useState<CommunityCollection | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [selectedKinds, setSelectedKinds] = useState<CommunityContentKind[]>([])
  const [offset, setOffset] = useState(0)
  const [detailContent, setDetailContent] = useState<CommunityContent | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(searchInput.trim())
      setOffset(0)
    }, 300)
    return () => {
      window.clearTimeout(timer)
    }
  }, [searchInput])

  const collectionsQuery = useQuery({
    queryKey: ['community', 'collections', query, offset],
    queryFn: () => fetchCommunityCollections({ query, limit: pageSize, offset }),
    enabled: !selectedCollection,
  })

  const activeKinds =
    selectedKinds.length === 0 || selectedKinds.length === CONTENT_KINDS.length
      ? []
      : CONTENT_KINDS.filter((item) => selectedKinds.includes(item))
  const allKindsChecked = activeKinds.length === 0

  const contentsQuery = useQuery({
    queryKey: [
      'community',
      'contents',
      query,
      activeKinds.join(','),
      offset,
      selectedCollection?.id ?? null,
    ],
    queryFn: () =>
      fetchCommunityContents({
        query,
        kinds: activeKinds.length > 0 ? activeKinds : undefined,
        collection_id: selectedCollection?.id,
        limit: pageSize,
        offset,
      }),
    enabled: Boolean(selectedCollection),
  })

  const activeQuery = selectedCollection ? contentsQuery : collectionsQuery
  const total = activeQuery.data?.total ?? 0
  const currentPage = Math.floor(offset / pageSize) + 1
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const items = activeQuery.data?.items ?? []

  const openCollection = (collection: CommunityCollection) => {
    setSelectedCollection(collection)
    setSearchInput('')
    setQuery('')
    setSelectedKinds([])
    setOffset(0)
  }

  const backToCollections = () => {
    setSelectedCollection(null)
    setSearchInput('')
    setQuery('')
    setSelectedKinds([])
    setOffset(0)
  }

  const toggleKind = (kind: CommunityContentKind, checked: boolean) => {
    setSelectedKinds((current) => {
      const next = checked ? [...current, kind] : current.filter((item) => item !== kind)
      return CONTENT_KINDS.filter((item) => next.includes(item))
    })
    setOffset(0)
  }

  const selectAllKinds = () => {
    setSelectedKinds([])
    setOffset(0)
  }

  const goToPage = (nextPage: number) => {
    setOffset((nextPage - 1) * pageSize)
  }

  const openContentDetail = (content: CommunityContent) => {
    setDetailContent(content)
    setDetailOpen(true)
  }

  const renderCollections = () => {
    return (
      <div className={styles.CardGrid}>
        {(items as CommunityCollection[]).map((collection) => {
          return (
            <button
              key={collection.id}
              type="button"
              className={styles.CollectionCard}
              aria-label={`查看集合 ${collection.name}`}
              onClick={() => openCollection(collection)}
            >
              <div className={styles.CollectionHead}>
                <FolderIcon
                  color={collection.color}
                  label={collection.name}
                  showLabel={false}
                  className={styles.CollectionFolder}
                />
                <div className={styles.CollectionInfo}>
                  <h2 className={styles.CollectionName}>{collection.name}</h2>
                  <p className={styles.CollectionMeta}>公开集合</p>
                </div>
                <span className={styles.Badge}>公开</span>
              </div>
              <div className={styles.CollectionStats}>
                <span>
                  <LuBookOpen />
                  {formatCount(collection.word_count)} 个单词/短语
                </span>
                <span>
                  <LuFileText />
                  {formatCount(collection.sentence_count)} 个句子
                </span>
              </div>
              <p className={styles.CardDate}>更新于 {formatDate(collection.updated_at)}</p>
            </button>
          )
        })}
      </div>
    )
  }

  const renderContents = () => {
    return (
      <div className={styles.ContentGrid}>
        {(items as CommunityContent[]).map((content) => {
          return (
            <button
              key={content.id}
              type="button"
              className={styles.ContentCard}
              aria-label={`查看${KIND_LABELS[content.kind]}详情 ${content.text}`}
              onClick={() => openContentDetail(content)}
            >
              <div className={styles.ContentHead}>
                <span className={styles.KindBadge} data-kind={content.kind}>
                  {KIND_LABELS[content.kind]}
                </span>
                {content.meta.phonetic && (
                  <span className={styles.Phonetic}>{content.meta.phonetic}</span>
                )}
              </div>
              <h2 className={styles.ContentText}>{content.text}</h2>
              {content.translation && (
                <p className={styles.ContentTranslation}>{content.translation}</p>
              )}
              <div className={styles.ContentFooter}>
                <div className={styles.ContentCollections}>
                  {content.collections.slice(0, 2).map((collection) => {
                    return (
                      <span key={collection.id} className={styles.CollectionTag}>
                        {collection.name}
                      </span>
                    )
                  })}
                </div>
                <span className={styles.CardDate}>{formatDate(content.updated_at)}</span>
              </div>
            </button>
          )
        })}
      </div>
    )
  }

  const renderBody = () => {
    if (activeQuery.isPending) {
      return (
        <div className={styles.StateCard}>
          <LuSearch className={styles.StateIcon} />
          <p>{selectedCollection ? '正在加载集合内容…' : '正在加载集合…'}</p>
        </div>
      )
    }
    if (activeQuery.isError) {
      return (
        <div className={styles.StateCard}>
          <LuSearch className={styles.StateIcon} />
          <p>{activeQuery.error instanceof Error ? activeQuery.error.message : '加载失败'}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              activeQuery.refetch()
            }}
          >
            重试
          </Button>
        </div>
      )
    }
    if (items.length === 0) {
      const emptyText = selectedCollection
        ? query
          ? `该集合中没有找到与「${query}」相关的内容`
          : '这个集合暂时还没有公开内容'
        : query
          ? `没有找到与「${query}」相关的集合`
          : '社区暂时还没有公开集合'
      return (
        <div className={styles.StateCard}>
          <LuSearch className={styles.StateIcon} />
          <p>{emptyText}</p>
        </div>
      )
    }
    return (
      <>
        {selectedCollection ? renderContents() : renderCollections()}
        <div className={styles.Pagination}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={offset === 0}
            onClick={() => {
              goToPage(currentPage - 1)
            }}
          >
            <LuArrowLeft className={styles.PageIcon} />
            上一页
          </Button>
          <span className={styles.PageInfo}>
            第 {currentPage} / {totalPages} 页 · 共 {total} 条
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={offset + pageSize >= total}
            onClick={() => {
              goToPage(currentPage + 1)
            }}
          >
            下一页
            <LuArrowRight className={styles.PageIcon} />
          </Button>
        </div>
      </>
    )
  }

  return (
    <div className={styles.Page}>
      <main className={styles.Main}>
        <section className={styles.Hero} aria-label="社区介绍">
          <h1 className={styles.Title}>发现社区共享的学习内容</h1>
          <p className={styles.Subtitle}>
            浏览大家公开的单词本、句库和学习内容，搜索找到适合你的英语学习资料。
          </p>
        </section>

        <section className={styles.Toolbar} aria-label="社区搜索">
          <label className={styles.Search}>
            <LuSearch className={styles.SearchIcon} />
            <input
              className={styles.SearchInput}
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value)
              }}
              placeholder={selectedCollection ? '搜索当前集合内容' : '搜索集合名称'}
              aria-label={selectedCollection ? '搜索当前集合内容' : '搜索集合名称'}
            />
          </label>
        </section>

        <section className={styles.Results} aria-live="polite">
          {selectedCollection && (
            <div className={styles.ActiveCollection}>
              <button
                type="button"
                className={styles.BackButton}
                onClick={() => backToCollections()}
              >
                <LuArrowLeft />
                返回集合
              </button>
              <div className={styles.ActiveCollectionInfo}>
                <FolderIcon
                  color={selectedCollection.color}
                  label={selectedCollection.name}
                  showLabel={false}
                  className={styles.ActiveCollectionFolder}
                />
                <div>
                  <h2 className={styles.ActiveCollectionName}>{selectedCollection.name}</h2>
                  <p className={styles.ActiveCollectionMeta}>
                    {formatCount(selectedCollection.word_count)} 个单词/短语 ·{' '}
                    {formatCount(selectedCollection.sentence_count)} 个句子
                  </p>
                </div>
              </div>
              <div className={styles.KindFilters} aria-label="内容类型">
                <Checkbox
                  className={styles.KindCheckbox}
                  checked={allKindsChecked}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      selectAllKinds()
                    }
                  }}
                >
                  全部
                </Checkbox>
                {CONTENT_KINDS.map((kind) => {
                  return (
                    <Checkbox
                      key={kind}
                      className={styles.KindCheckbox}
                      checked={selectedKinds.includes(kind)}
                      onCheckedChange={(checked) => {
                        toggleKind(kind, checked)
                      }}
                    >
                      {KIND_LABELS[kind]}
                    </Checkbox>
                  )
                })}
              </div>
            </div>
          )}
          {renderBody()}
        </section>
      </main>
      <ContentDetailDialog content={detailContent} open={detailOpen} onOpenChange={setDetailOpen} />
    </div>
  )
}

export default CommunityPage
