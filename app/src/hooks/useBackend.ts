import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { UnlistenFn } from '@tauri-apps/api/event'
import {
  ApiError,
  getBackendInfo,
  resetBackendResolution,
  resolveBackendUrl,
  setBackendUnreachableHandler,
} from '@/api/client'
import { translate } from '@/services/i18n'
import type { BackendInfo, HealthResponse } from '@/types'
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

const HEALTH_POLL_INTERVAL = 5000
const HEALTH_RESTART_COOLDOWN = 10_000
const HEALTH_FAILURES_BEFORE_RESTART = 2

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export const useBackend = () => {
  const [state, setState] = useState<BackendRuntimeState>(INITIAL_STATE)
  const stateRef = useRef(state)
  const connectId = useRef(0)
  const restarting = useRef(false)
  const lastRestartAt = useRef(0)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const connect = useCallback(async (silent = false) => {
    const id = ++connectId.current

    if (!silent) {
      setState((previous) => ({ ...previous, status: 'connecting', error: null }))
    }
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
      if (id !== connectId.current) return
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : translate('error.backendStart')
      setState({ status: 'error', url: info?.url ?? null, info, error: message })
      return
    }

    if (id !== connectId.current) return
    setState((previous) =>
      silent
        ? { ...previous, url, info }
        : { ...previous, status: 'connecting', url, info, error: null }
    )

    for (let attempt = 0; attempt < 90; attempt += 1) {
      if (id !== connectId.current) return

      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 1600)
      try {
        const response = await fetch(`${url}/health`, {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (response.ok) {
          if (id !== connectId.current) return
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

    if (id !== connectId.current) return
    setState({
      status: 'error',
      url,
      info,
      error: translate('error.backendNoResponse', { url }),
    })
  }, [])

  const probeHealth = useCallback(async (): Promise<boolean> => {
    const url = stateRef.current.url
    if (!url) return false
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 1500)
    try {
      const response = await fetch(`${url}/health`, {
        signal: controller.signal,
        cache: 'no-store',
      })
      return response.ok
    } catch {
      return false
    } finally {
      window.clearTimeout(timer)
    }
  }, [])

  const requestRestart = useCallback(
    async (force = false) => {
      if (!isTauri() || restarting.current) return
      if (Date.now() - lastRestartAt.current < HEALTH_RESTART_COOLDOWN) return
      if (!force && (await probeHealth())) return

      restarting.current = true
      lastRestartAt.current = Date.now()
      try {
        await invoke('restart_backend')
      } catch {
        // The command is unavailable outside the desktop shell.
      } finally {
        resetBackendResolution()
        await connect(true)
        restarting.current = false
      }
    },
    [connect, probeHealth]
  )

  const healthQuery = useQuery({
    queryKey: ['backend-health', state.url],
    queryFn: async () => {
      if (!state.url) throw new Error('missing backend url')
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 4000)
      try {
        const response = await fetch(`${state.url}/health`, {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return (await response.json()) as HealthResponse
      } finally {
        window.clearTimeout(timer)
      }
    },
    enabled: state.status === 'ready' && Boolean(state.url),
    refetchInterval: HEALTH_POLL_INTERVAL,
    refetchIntervalInBackground: true,
    retry: false,
    staleTime: 0,
  })

  useEffect(() => {
    if (healthQuery.isError && healthQuery.failureCount >= HEALTH_FAILURES_BEFORE_RESTART) {
      void requestRestart(true)
    }
  }, [healthQuery.failureCount, healthQuery.isError, requestRestart])

  useEffect(() => {
    setBackendUnreachableHandler(() => {
      void requestRestart()
    })
    return () => setBackendUnreachableHandler(null)
  }, [requestRestart])

  const retry = useCallback(async () => {
    if (isTauri()) {
      try {
        await invoke('restart_backend')
      } catch {
        // Not running inside Tauri (for example `npm run dev` in a browser).
      }
    }
    await connect()
  }, [connect])

  useEffect(() => {
    void connect()
  }, [connect])

  useEffect(() => {
    let disposed = false
    let unlisten: UnlistenFn | undefined

    listen<BackendInfo>('backend-restarted', () => {
      void connect(stateRef.current.status === 'ready')
    })
      .then((dispose) => {
        if (disposed) {
          dispose()
        } else {
          unlisten = dispose
        }
      })
      .catch(() => {
        // The event API is unavailable outside Tauri.
      })

    return () => {
      disposed = true
      unlisten?.()
    }
  }, [connect])

  return { state, retry }
}
