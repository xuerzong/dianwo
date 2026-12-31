import type React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PortalContainerProvider } from '@dianwo.co/ui'
import { runWithGuidePreview, type GuidePreviewRuntime } from './preview-runtime'

export const bootGuideLogin = async (preview: GuidePreviewRuntime): Promise<React.ReactNode> => {
  await import('../../web/app/globals.css')
  const { LoginForm } = await import('../../web/components/LoginForm')
  if (!preview.queryClient) {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          refetchOnWindowFocus: false,
          retry: false,
        },
      },
    })
    const originalFetchQuery = client.fetchQuery.bind(client)
    client.fetchQuery = ((...args: Parameters<typeof client.fetchQuery>) => {
      return runWithGuidePreview(preview, () => originalFetchQuery(...args))
    }) as typeof client.fetchQuery
    const cache = client.getQueryCache()
    const originalBuild = cache.build.bind(cache)
    cache.build = ((queryClient, options, state) => {
      const query = originalBuild(queryClient, options, state)
      const originalFetch = query.fetch.bind(query)
      query.fetch = ((...args: Parameters<typeof query.fetch>) => {
        return runWithGuidePreview(preview, () => originalFetch(...args))
      }) as typeof query.fetch
      return query
    }) as typeof cache.build
    preview.queryClient = client
  }
  return (
    <PortalContainerProvider container={preview.root}>
      <QueryClientProvider client={preview.queryClient}>
        <LoginForm desktop />
      </QueryClientProvider>
    </PortalContainerProvider>
  )
}
