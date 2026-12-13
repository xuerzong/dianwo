import type React from 'react'
import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { BootScreen } from '@/components/BootScreen'
import { FullscreenLoader } from '@/components/FullscreenLoader'
import { Toaster } from '@/components/Toaster'
import { UpdateChecker } from '@/components/UpdateChecker'
import { AppProvider } from '@/context/AppContext'
import { SettingsModalProvider } from '@/context/SettingsModalContext'
import { useBackend } from '@/hooks/useBackend'
import { router } from '@/router'

const App: React.FC = () => {
  const { state, retry } = useBackend()

  useEffect(() => {
    const handleBackspace = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace') return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return
      }
      event.preventDefault()
    }

    document.addEventListener('keydown', handleBackspace)
    return () => document.removeEventListener('keydown', handleBackspace)
  }, [])

  let content: React.ReactNode

  if (state.status === 'connecting') {
    content = <BootScreen status="connecting" />
  } else if (state.status === 'error') {
    content = (
      <BootScreen
        status="error"
        error={state.error}
        logPath={state.info?.logPath ?? null}
        onRetry={retry}
      />
    )
  } else {
    content = (
      <AppProvider backendUrl={state.url ?? ''} backendInfo={state.info}>
        <SettingsModalProvider>
          <UpdateChecker />
          <RouterProvider router={router} />
        </SettingsModalProvider>
        <Toaster />
      </AppProvider>
    )
  }

  return (
    <>
      {content}
      <FullscreenLoader />
    </>
  )
}

export default App
