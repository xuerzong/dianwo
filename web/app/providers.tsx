'use client'

import type React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PortalContainerProvider, Toaster } from '@dianwo.co/ui'
import { ThemeProvider } from '@/context/ThemeContext'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  },
})

const Providers: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <PortalContainerProvider container={null}>
          {children}
          <Toaster />
        </PortalContainerProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default Providers
