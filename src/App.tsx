import type React from 'react'
import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { BootScreen } from '@/components/BootScreen'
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

  if (state.status === 'connecting') {
    return <BootScreen status="connecting" />
  }

  if (state.status === 'error') {
    return (
      <BootScreen
        status="error"
        error={state.error}
        logPath={state.info?.logPath ?? null}
        onRetry={retry}
      />
    )
  }

  return (
    <AppProvider backendUrl={state.url ?? ''} backendInfo={state.info}>
      <SettingsModalProvider>
        <RouterProvider router={router} />
      </SettingsModalProvider>
    </AppProvider>
  )
}

export default App
