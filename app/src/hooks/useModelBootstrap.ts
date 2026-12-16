import { useCallback, useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/client'
import { translate } from '@/services/i18n'
import type { DownloadStatus, ModelStatus } from '@/types'

export type ModelBootstrapStatus = 'checking' | 'downloading' | 'ready' | 'error'

const modelsReady = (models: ModelStatus | undefined): boolean => {
  return Boolean(models?.spacy.available && models?.kokoro.available)
}

const errorMessage = (error: unknown, fallbackKey: 'error.modelsStatus' | 'error.modelDownload') => {
  if (error instanceof Error && error.message) {
    return error.message
  }
  return translate(fallbackKey)
}

export const useModelBootstrap = (backendUrl: string | null) => {
  const enabled = Boolean(backendUrl)
  const queryClient = useQueryClient()
  const ensuredRef = useRef(false)

  const modelsQuery = useQuery({
    queryKey: ['model-bootstrap-models', backendUrl],
    queryFn: () => api.modelsStatus(),
    enabled,
    retry: false,
    refetchInterval: (query) => {
      if (modelsReady(query.state.data)) {
        return false
      }
      return 800
    },
  })
  const ready = modelsReady(modelsQuery.data)

  const downloadQuery = useQuery({
    queryKey: ['model-bootstrap-download', backendUrl],
    queryFn: () => api.downloadStatus(),
    enabled: enabled && !ready,
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'running' || status === 'idle') {
        return 400
      }
      return false
    },
  })

  const startMutation = useMutation({
    mutationFn: () => {
      return api.startDownload({ kind: 'all', precision: 'fp16' })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['model-bootstrap-download', backendUrl] })
    },
  })
  const startDownload = startMutation.mutate

  useEffect(() => {
    if (!enabled || ready || ensuredRef.current) {
      return
    }
    if (!modelsQuery.data || downloadQuery.data?.status !== 'idle') {
      return
    }
    ensuredRef.current = true
    startDownload()
  }, [downloadQuery.data?.status, enabled, modelsQuery.data, ready, startDownload])

  const retry = useCallback(async () => {
    ensuredRef.current = true
    try {
      await startMutation.mutateAsync()
    } catch {
      // The job may already be running; refetching below picks up its status.
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['model-bootstrap-models', backendUrl] }),
      queryClient.invalidateQueries({ queryKey: ['model-bootstrap-download', backendUrl] }),
    ])
  }, [backendUrl, queryClient, startMutation])

  const download: DownloadStatus | null = downloadQuery.data ?? null
  let status: ModelBootstrapStatus = 'checking'
  let error: string | null = null

  if (ready) {
    status = 'ready'
  } else if (download?.status === 'error') {
    status = 'error'
    error = download.error ?? translate('error.modelDownload')
  } else if (modelsQuery.isError) {
    status = 'error'
    error = errorMessage(modelsQuery.error, 'error.modelsStatus')
  } else if (downloadQuery.isError) {
    status = 'error'
    error = errorMessage(downloadQuery.error, 'error.modelDownload')
  } else if (modelsQuery.data && download) {
    status = 'downloading'
  }

  return { status, error, download, retry }
}
