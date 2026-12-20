'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button, FolderIcon } from '@dianwo/ui'
import { LuArrowLeft, LuArrowRight, LuChevronRight, LuSearch } from 'react-icons/lu'
import type { CommunityCollection } from '@/services/community'
import { useRouterStuff } from '@/hooks/useRouterStuff'
import styles from './index.module.less'

interface ResourceCollectionsViewProps {
  collections: CommunityCollection[]
  query: string
  pageNo: number
  pageSize: number
  total: number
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

export const ResourceCollectionsView: React.FC<ResourceCollectionsViewProps> = ({
  collections,
  query,
  pageNo,
  pageSize,
  total,
}) => {
  const { queryParams } = useRouterStuff()
  const [searchInput, setSearchInput] = useState(query)

  useEffect(() => {
    setSearchInput(query)
  }, [query])

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === query) {
      return
    }
    const timer = window.setTimeout(() => {
      if (trimmed) {
        queryParams({ set: { q: trimmed, pageNo: '1' } })
        return
      }
      queryParams({ del: ['q', 'pageNo'] })
    }, 300)
    return () => {
      window.clearTimeout(timer)
    }
  }, [query, queryParams, searchInput])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const goToPage = (nextPage: number) => {
    queryParams({
      set: { pageNo: String(nextPage), pageSize: String(pageSize) },
      scroll: true,
    })
  }

  return (
    <div className={styles.Page}>
      <main className={styles.Main}>
        <section className={styles.Hero} aria-label="资源介绍">
          <h1 className={styles.Title}>发现共享的学习资源</h1>
          <p className={styles.Subtitle}>
            浏览大家公开的单词本、句库和学习内容，搜索找到适合你的英语学习资料。
          </p>
        </section>

        <section className={styles.Toolbar} aria-label="资源搜索">
          <label className={styles.Search}>
            <LuSearch className={styles.SearchIcon} />
            <input
              className={styles.SearchInput}
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="搜索集合名称"
              aria-label="搜索集合名称"
            />
          </label>
        </section>

        <section className={styles.Results} aria-live="polite">
          {collections.length === 0 ? (
            <div className={styles.StateCard}>
              <LuSearch className={styles.StateIcon} />
              <p>{query ? `没有找到与「${query}」相关的集合` : '暂时还没有公开资源'}</p>
            </div>
          ) : (
            <div className={styles.CollectionList}>
              {collections.map((collection) => {
                return (
                  <Link
                    key={collection.id}
                    href={`/resources/${collection.id}`}
                    className={styles.CollectionRow}
                    aria-label={`查看集合 ${collection.name}`}
                  >
                    <FolderIcon
                      color={collection.color}
                      label={collection.name}
                      showLabel={false}
                      className={styles.CollectionFolder}
                    />
                    <div className={styles.CollectionInfo}>
                      <div className={styles.CollectionTitleRow}>
                        <h2 className={styles.CollectionName}>{collection.name}</h2>
                        <span className={styles.Badge}>公开</span>
                      </div>
                      <div className={styles.CollectionMetaRow}>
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
              })}
            </div>
          )}
          {total > 0 && (
            <div className={styles.Pagination}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pageNo <= 1}
                onClick={() => goToPage(pageNo - 1)}
              >
                <LuArrowLeft className={styles.PageIcon} />
                上一页
              </Button>
              <span className={styles.PageInfo}>
                第 {pageNo} / {totalPages} 页 · 共 {total} 条
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pageNo >= totalPages}
                onClick={() => goToPage(pageNo + 1)}
              >
                下一页
                <LuArrowRight className={styles.PageIcon} />
              </Button>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
