'use client'

import type React from 'react'
import { useState } from 'react'
import Link from 'next/link'
import { Button, FolderIcon } from '@dianwo/ui'
import { LuArrowLeft, LuArrowRight, LuChevronRight, LuFolderOpen } from 'react-icons/lu'
import { FolderPlus } from 'lucide-react'
import type { CommunityCollection } from '@/services/community'
import { CollectionCreateDialog } from '@/components/CollectionCreateDialog'
import { UserAvatar } from '@/components/UserAvatar'
import { usePagination } from '@/hooks/usePagination'
import styles from './index.module.less'

interface UserProfileViewProps {
  userName: string
  avatarSeed: string
  userAvatar: string | null
  joinedAt: string
  isOwner: boolean
  collections: CommunityCollection[]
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

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  userName,
  avatarSeed,
  userAvatar,
  joinedAt,
  isOwner,
  collections,
  pageSize,
  total,
}) => {
  const [createOpen, setCreateOpen] = useState(false)
  const { pagination, setPagination } = usePagination(pageSize)
  const pageNo = pagination.pageIndex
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
    <div className={styles.Page}>
      <main className={styles.Main}>
        <aside className={styles.Sidebar} aria-label="用户资料">
          <div className={styles.Avatar}>
            <UserAvatar seed={avatarSeed} src={userAvatar} alt={userName} />
          </div>
          <div className={styles.ProfileInfo}>
            <h1 className={styles.UserName}>{userName}</h1>
            <p className={styles.ProfileMeta}>
              <span>
                {total} 个{isOwner ? '集合' : '分享集合'}
              </span>
              {joinedAt && (
                <>
                  <span className={styles.MetaSeparator}>·</span>
                  <span>加入于 {joinedAt}</span>
                </>
              )}
            </p>
          </div>
        </aside>
        <section className={styles.Collections} aria-label={isOwner ? '我的集合' : '分享的集合'}>
          <div className={styles.SectionHead}>
            <div className={styles.SectionHeadMain}>
              <h2 className={styles.SectionTitle}>{isOwner ? '我的集合' : '分享的集合'}</h2>
              <span className={styles.SectionCount}>
                {isOwner ? `${total} 个集合（私有与公开）` : `${total} 个公开集合`}
              </span>
            </div>
            {isOwner && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                className={styles.CreateButton}
                onClick={() => setCreateOpen(true)}
              >
                <FolderPlus className={styles.CreateButtonIcon} />
                创建集合
              </Button>
            )}
          </div>

          {collections.length === 0 ? (
            <div className={styles.StateCard}>
              <LuFolderOpen className={styles.StateIcon} />
              <p>{isOwner ? '你还没有创建集合' : '这个用户还没有分享公开集合'}</p>
            </div>
          ) : (
            <div className={styles.CollectionList}>
              {collections.map((collection) => {
                const isPublic = collection.visibility === 'public'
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
                        <h3 className={styles.CollectionName}>{collection.name}</h3>
                        <span className={styles.Badge} data-visibility={collection.visibility}>
                          {isPublic ? '公开' : '私有'}
                        </span>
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
      {isOwner && <CollectionCreateDialog open={createOpen} onOpenChange={setCreateOpen} />}
    </div>
  )
}
