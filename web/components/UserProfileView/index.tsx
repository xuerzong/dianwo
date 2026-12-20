'use client'

import type React from 'react'
import { useState } from 'react'
import { Button } from '@dianwo.co/ui'
import { LuArrowLeft, LuArrowRight, LuFolderOpen } from 'react-icons/lu'
import { FolderPlus } from 'lucide-react'
import type { CommunityCollection } from '@/services/community'
import { CollectionCreateDialog } from '@/components/CollectionCreateDialog'
import { CollectionListItem } from '@/components/CollectionListItem'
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
              <span className={styles.SectionCount}>{total} 个集合</span>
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
              <p>{isOwner ? '你还没有创建集合' : '这个用户还没有集合'}</p>
            </div>
          ) : (
            <div className={styles.CollectionList}>
              {collections.map((collection) => {
                return (
                  <CollectionListItem
                    key={collection.id}
                    collection={collection}
                    href={
                      collection.share_id
                        ? `/share/${encodeURIComponent(collection.share_id)}`
                        : `/resources/${encodeURIComponent(collection.id)}`
                    }
                    showOrigin
                  />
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
