import type React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PortalContainerProvider } from '@dianwo.co/ui'
import { getBackendInfo } from '../../app/src/api/client'
import { runWithGuidePreview, type GuidePreviewRuntime } from './preview-runtime'

const wrapQueryClient = (client: QueryClient, preview: GuidePreviewRuntime): QueryClient => {
  const wrap = <T extends (...args: never[]) => unknown>(fn: T): T => {
    return ((...args: never[]) => runWithGuidePreview(preview, () => fn(...args))) as T
  }
  client.fetchQuery = wrap(client.fetchQuery.bind(client) as typeof client.fetchQuery)
  client.fetchInfiniteQuery = wrap(
    client.fetchInfiniteQuery.bind(client) as typeof client.fetchInfiniteQuery
  )
  client.prefetchQuery = wrap(client.prefetchQuery.bind(client) as typeof client.prefetchQuery)
  client.prefetchInfiniteQuery = wrap(
    client.prefetchInfiniteQuery.bind(client) as typeof client.prefetchInfiniteQuery
  )
  return client
}

const createGuideQueryClient = (preview: GuidePreviewRuntime): QueryClient => {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: false,
      },
    },
  })
  preview.queryClient = wrapQueryClient(client, preview)
  const cache = preview.queryClient.getQueryCache()
  const originalBuild = cache.build.bind(cache)
  cache.build = ((queryClient, options, state) => {
    const query = originalBuild(queryClient, options, state)
    const originalFetch = query.fetch.bind(query)
    query.fetch = ((...args: Parameters<typeof query.fetch>) => {
      return runWithGuidePreview(preview, () => originalFetch(...args))
    }) as typeof query.fetch
    return query
  }) as typeof cache.build
  return preview.queryClient
}

export const bootGuideShot = async (
  preview: GuidePreviewRuntime,
  initialPath: string
): Promise<React.ReactNode> => {
  await import('../../packages/ui/components/colors.css?guide-preview')
  await import('../../app/src/styles/global.less')
  const [{ default: GuideShotApp }, windowApi, utils, constants, backendInfo] = await Promise.all([
    import('./shot-app'),
    import('../../app/src/lib/window'),
    import('../../app/src/utils'),
    import('@dianwo.co/constants'),
    getBackendInfo(),
  ])
  const platform = utils.getPlatformClassName()
  if (platform) {
    preview.stage.classList.add(platform)
  }
  windowApi.applyDesktopWindowTheme(document.documentElement.classList.contains('dark'))
  constants.embedColorRgbVarsToHead(constants.themeColors)
  const queryClient = preview.queryClient ?? createGuideQueryClient(preview)
  return (
    <PortalContainerProvider container={preview.root}>
      <QueryClientProvider client={queryClient}>
        <GuideShotApp
          initialPath={initialPath}
          themeRoot={preview.stage}
          toasterId={preview.id}
          backendInfo={backendInfo}
        />
      </QueryClientProvider>
    </PortalContainerProvider>
  )
}
