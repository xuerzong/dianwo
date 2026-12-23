'use client'

import { useEffect, useMemo } from 'react'
import {
  DEFAULT_PAGE_SIZE,
  LEGACY_PAGE_QUERY_PARAM,
  PAGE_QUERY_PARAM,
} from '@/lib/constant/pagination'
import { parsePositiveInt } from '@/lib/resource-query'
import { useRouterStuff } from '@/hooks/useRouterStuff'
import { useTablePagination } from '@/hooks/useTablePagination'

export type { PaginationState } from '@/hooks/useTablePagination'

const parsePage = (value: string | null): number => {
  return parsePositiveInt(value, 1)
}

const readPageParam = (searchParams: URLSearchParams): string | null => {
  return searchParams.get(PAGE_QUERY_PARAM) ?? searchParams.get(LEGACY_PAGE_QUERY_PARAM)
}

export const usePagination = (pageSize = DEFAULT_PAGE_SIZE) => {
  const { searchParams, queryParams } = useRouterStuff()
  const rawPage = readPageParam(searchParams)
  const page = useMemo(() => parsePage(rawPage), [rawPage])

  const { pagination, setPagination } = useTablePagination({
    pageSize,
    page,
    onPageChange: (nextPage) => {
      const currentPage = parsePage(readPageParam(searchParams))
      if (currentPage === nextPage) {
        return
      }
      if (nextPage <= 1) {
        queryParams({ del: [PAGE_QUERY_PARAM, LEGACY_PAGE_QUERY_PARAM] })
        return
      }
      queryParams({
        set: { [PAGE_QUERY_PARAM]: String(nextPage) },
        del: LEGACY_PAGE_QUERY_PARAM,
      })
    },
  })

  useEffect(() => {
    setPagination((previous) => {
      if (previous.pageIndex === page) {
        return previous
      }
      return {
        ...previous,
        pageIndex: page,
      }
    })
  }, [page, setPagination])

  return { pagination, setPagination }
}
