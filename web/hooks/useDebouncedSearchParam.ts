'use client'

import { useEffect, useState } from 'react'
import { useRouterStuff } from '@/hooks/useRouterStuff'

export const useDebouncedSearchParam = (query: string) => {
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
        queryParams({ set: { q: trimmed }, del: ['page', 'pageNo'] })
        return
      }
      queryParams({ del: ['q', 'page', 'pageNo'] })
    }, 300)
    return () => {
      window.clearTimeout(timer)
    }
  }, [query, queryParams, searchInput])

  return { searchInput, setSearchInput, queryParams }
}
