'use client'

import type React from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { Button } from '@dianwo.co/ui'
import { LuArrowLeft, LuArrowRight } from 'react-icons/lu'
import type { PaginationState } from '@/hooks/useTablePagination'
import styles from './index.module.less'

interface PaginationBarProps {
  page: number
  pageSize: number
  total: number
  setPagination: Dispatch<SetStateAction<PaginationState>>
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  pageSize,
  total,
  setPagination,
}) => {
  if (total <= 0) {
    return null
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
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
    <div className={styles.Pagination}>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={page <= 1}
        onClick={() => goToPage(page - 1)}
      >
        <LuArrowLeft className={styles.PageIcon} />
        上一页
      </Button>
      <span className={styles.PageInfo}>
        第 {page} / {totalPages} 页 · 共 {total} 条
      </span>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => goToPage(page + 1)}
      >
        下一页
        <LuArrowRight className={styles.PageIcon} />
      </Button>
    </div>
  )
}
