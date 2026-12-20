'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@dianwo/ui'
import {
  LuArrowLeft,
  LuArrowRight,
  LuBookOpen,
  LuFileText,
  LuFolderOpen,
  LuSearch,
} from 'react-icons/lu'
import {
  fetchCommunityCollections,
  fetchCommunityContents,
  type CommunityCollection,
  type CommunityContent,
  type CommunityContentKind,
} from '@/services/community'
import styles from './page.module.less'

const pageSize = 12

type CommunityTab = 'collections' | 'contents'
type KindFilter = 'all' | CommunityContentKind

const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'word', label: '单词' },
  { value: 'phrase', label: '短语' },
  { value: 'sentence', label: '句子' },
]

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
  const [tab, setTab] = useState<CommunityTab>('collections')
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')
  const [offset, setOffset] = useState(0)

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
    enabled: tab === 'collections',
  })

  const contentsQuery = useQuery({
    queryKey: ['community', 'contents', query, kind, offset],
    queryFn: () =>
      fetchCommunityContents({
        query,
        kind: kind === 'all' ? undefined : kind,
        limit: pageSize,
        offset,
      }),
    enabled: tab === 'contents',
  })

  const activeQuery = tab === 'collections' ? collectionsQuery : contentsQuery
  const total = activeQuery.data?.total ?? 0
  const currentPage = Math.floor(offset / pageSize) + 1
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const items = activeQuery.data?.items ?? []

  const changeTab = (nextTab: CommunityTab) => {
    setTab(nextTab)
    setOffset(0)
  }

  const changeKind = (nextKind: KindFilter) => {
    setKind(nextKind)
    setOffset(0)
  }

  const goToPage = (nextPage: number) => {
    setOffset((nextPage - 1) * pageSize)
  }

  const renderCollections = () => {
    return (
      <div className={styles.CardGrid}>
        {(items as CommunityCollection[]).map((collection) => {
          return (
            <article key={collection.id} className={styles.CollectionCard}>
              <div className={styles.CollectionHead}>
                <span
                  className={styles.CollectionIcon}
                  style={{ backgroundColor: collection.color }}
                >
                  <LuFolderOpen />
                </span>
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
            </article>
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
            <article key={content.id} className={styles.ContentCard}>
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
            </article>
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
          <p>正在加载社区内容…</p>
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
      return (
        <div className={styles.StateCard}>
          <LuSearch className={styles.StateIcon} />
          <p>{query ? `没有找到与「${query}」相关的内容` : '社区暂时还没有公开内容'}</p>
        </div>
      )
    }
    return (
      <>
        {tab === 'collections' ? renderCollections() : renderContents()}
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

        <section className={styles.Toolbar} aria-label="社区筛选">
          <div className={styles.Tabs} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'collections'}
              className={styles.Tab}
              data-active={tab === 'collections' ? 'true' : undefined}
              onClick={() => {
                changeTab('collections')
              }}
            >
              <LuFolderOpen />
              集合
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'contents'}
              className={styles.Tab}
              data-active={tab === 'contents' ? 'true' : undefined}
              onClick={() => {
                changeTab('contents')
              }}
            >
              <LuBookOpen />
              内容
            </button>
          </div>
          <label className={styles.Search}>
            <LuSearch className={styles.SearchIcon} />
            <input
              className={styles.SearchInput}
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value)
              }}
              placeholder={tab === 'collections' ? '搜索集合名称' : '搜索单词、短语、句子或翻译'}
              aria-label="搜索社区内容"
            />
          </label>
        </section>

        {tab === 'contents' && (
          <div className={styles.KindFilters} aria-label="内容类型">
            {KIND_OPTIONS.map((option) => {
              return (
                <button
                  key={option.value}
                  type="button"
                  className={styles.KindFilter}
                  data-active={kind === option.value ? 'true' : undefined}
                  onClick={() => {
                    changeKind(option.value)
                  }}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        )}

        <section className={styles.Results} aria-live="polite">
          {renderBody()}
        </section>
      </main>
    </div>
  )
}

export default CommunityPage
