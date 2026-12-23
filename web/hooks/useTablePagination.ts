'use client'

import { useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'

export interface PaginationState {
  pageIndex: number
  pageSize: number
}

interface UseTablePaginationOptions {
  pageSize: number
  page: number
  onPageChange?: (page: number) => void
}

interface UseTablePaginationResult {
  pagination: PaginationState
  setPagination: Dispatch<SetStateAction<PaginationState>>
}

export const useTablePagination = ({
  pageSize,
  page,
  onPageChange,
}: UseTablePaginationOptions): UseTablePaginationResult => {
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: page,
    pageSize,
  })
  const onPageChangeRef = useRef(onPageChange)
  const isFirstRenderRef = useRef(true)
  const syncedPageRef = useRef(page)

  useEffect(() => {
    onPageChangeRef.current = onPageChange
  }, [onPageChange])

  useEffect(() => {
    syncedPageRef.current = page
    setPagination((previous) => {
      if (previous.pageIndex === page && previous.pageSize === pageSize) {
        return previous
      }
      return {
        ...previous,
        pageIndex: page,
        pageSize,
      }
    })
  }, [page, pageSize])

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false
      return
    }
    if (pagination.pageIndex === syncedPageRef.current) {
      return
    }
    syncedPageRef.current = pagination.pageIndex
    onPageChangeRef.current?.(pagination.pageIndex)
  }, [pagination.pageIndex])

  return { pagination, setPagination }
}
