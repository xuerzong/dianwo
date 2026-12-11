import { useCallback, useEffect, useState } from 'react'
import { ApiError, getBackendInfo, resetBackendResolution, resolveBackendUrl } from '@/api/client'
import { translate } from '@/services/i18n'
import type { BackendInfo } from '@/types'
import { sleep } from '@/utils'

export type BackendConnectionStatus = 'connecting' | 'ready' | 'error'

export interface BackendRuntimeState {
  status: BackendConnectionStatus
  url: string | null
  info: BackendInfo | null
  error: string | null
}

const INITIAL_STATE: BackendRuntimeState = {
  status: 'connecting',
  url: null,
  info: null,
  error: null,
}

export const useBackend = () => {
  const [state, setState] = useState<BackendRuntimeState>(INITIAL_STATE)

  const connect = useCallback(async () => {
    setState((previous) => ({ ...previous, status: 'connecting', error: null }))
    resetBackendResolution()

    let info: BackendInfo | null = null
    try {
      info = await getBackendInfo()
    } catch {
      // Ignore: resolveBackendUrl will produce a useful error.
    }

    let url: string
    try {
      url = await resolveBackendUrl()
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : translate('error.backendStart')
      setState({ status: 'error', url: info?.url ?? null, info, error: message })
      return
    }

    for (let attempt = 0; attempt < 90; attempt += 1) {
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 1600)
      try {
        const response = await fetch(`${url}/health`, {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (response.ok) {
          setState({ status: 'ready', url, info, error: null })
          return
        }
      } catch {
        // The backend may still be starting; retry below.
      } finally {
        window.clearTimeout(timer)
      }
      await sleep(400)
    }

    setState({
      status: 'error',
      url,
      info,
      error: translate('error.backendNoResponse', { url }),
    })
  }, [])

  useEffect(() => {
    connect()
  }, [connect])

  return { state, retry: connect }
}
