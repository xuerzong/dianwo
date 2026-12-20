'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { Button } from '@dianwo.co/ui'
import { LuArrowLeft, LuArrowRight, LuSearch } from 'react-icons/lu'
import type { CommunityCollection } from '@/services/community'
import { CollectionListItem } from '@/components/CollectionListItem'
import { useRouterStuff } from '@/hooks/useRouterStuff'
import { usePagination } from '@/hooks/usePagination'
import styles from './index.module.less'

interface ResourceCollectionsViewProps {
  collections: CommunityCollection[]
  query: string
  pageSize: number
  total: number
}

export const ResourceCollectionsView: React.FC<ResourceCollectionsViewProps> = ({
  collections,
  query,
  pageSize,
  total,
}) => {
  const { queryParams } = useRouterStuff()
  const { pagination, setPagination } = usePagination(pageSize)
  const pageNo = pagination.pageIndex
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
        queryParams({ set: { q: trimmed }, del: ['page', 'pageNo'] })
        return
      }
      queryParams({ del: ['q', 'page', 'pageNo'] })
    }, 300)
    return () => {
      window.clearTimeout(timer)
    }
  }, [query, queryParams, searchInput])

  const totalPages = Math.max(1, Math.ceil(total / pagination.pageSize))
  const goToPage = (nextPage: number) => {
    setPagination((previous) => {
      if (previous.pageIndex === nextPage) {
        return previous
      }
      return {
        ...previous,
        pageIndex: nextPage,
      }
    })
  }

  return (
    <div className={styles.Content}>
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
              return <CollectionListItem key={collection.id} collection={collection} />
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
    </div>
  )
}
