'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback } from 'react'

type QueryParamValue = string | string[] | undefined

interface QueryParamsOptions {
  set?: Record<string, string | string[]>
  del?: string | string[]
  replace?: boolean
  scroll?: boolean
  getNewPath?: boolean
  arrayDelimiter?: string
}

interface GetQueryStringOptions {
  include?: string[]
  exclude?: string[]
}

export const useRouterStuff = () => {
  const pathname = usePathname() ?? ''
  const router = useRouter()
  const searchParams = useSearchParams()
  const searchParamsObj = Object.fromEntries(searchParams.entries())

  const getQueryString = useCallback(
    (kv?: Record<string, QueryParamValue>, opts?: GetQueryStringOptions) => {
      let nextParams = new URLSearchParams(searchParams)
      if (opts?.include) {
        const filtered = new URLSearchParams()
        searchParams.forEach((value, key) => {
          if (opts.include?.includes(key)) {
            filtered.set(key, value)
          }
        })
        nextParams = filtered
      }
      if (opts?.exclude) {
        opts.exclude.forEach((key) => {
          nextParams.delete(key)
        })
      }
      if (kv) {
        Object.entries(kv).forEach(([key, value]) => {
          if (value === undefined) {
            nextParams.delete(key)
            return
          }
          nextParams.set(key, Array.isArray(value) ? value.join(',') : value)
        })
      }
      const queryString = nextParams.toString()
      return queryString.length > 0 ? `?${queryString}` : ''
    },
    [searchParams]
  )

  const queryParams = useCallback(
    ({
      set,
      del,
      replace = false,
      scroll = false,
      getNewPath = false,
      arrayDelimiter = ',',
    }: QueryParamsOptions) => {
      const nextParams = new URLSearchParams(searchParams)
      if (set) {
        Object.entries(set).forEach(([key, value]) => {
          nextParams.set(key, Array.isArray(value) ? value.join(arrayDelimiter) : value)
        })
      }
      if (del) {
        if (Array.isArray(del)) {
          del.forEach((key) => {
            nextParams.delete(key)
          })
        } else {
          nextParams.delete(del)
        }
      }
      const queryString = nextParams.toString()
      const newPath = `${pathname}${queryString.length > 0 ? `?${queryString}` : ''}`
      if (getNewPath) {
        return newPath
      }
      if (replace) {
        router.replace(newPath, { scroll: false })
        return
      }
      router.push(newPath, { scroll })
    },
    [pathname, router, searchParams]
  )

  return {
    pathname,
    router,
    searchParams,
    searchParamsObj,
    queryParams,
    getQueryString,
  }
}
