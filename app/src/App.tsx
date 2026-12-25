import type React from 'react'
import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { Toaster, UiMessagesProvider, ZIndexProvider } from '@dianwo.co/ui'
import { BootScreen } from '@/components/BootScreen'
import { LoginScreen } from '@/components/LoginScreen'
import { FullscreenLoader } from '@/components/FullscreenLoader'
import { UpdateChecker } from '@/components/UpdateChecker'
import { AppProvider } from '@/context/AppContext'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import { SettingsModalProvider } from '@/context/SettingsModalContext'
import { SyncProvider } from '@/context/SyncContext'
import { useBackend } from '@/hooks/useBackend'
import { useModelBootstrap } from '@/hooks/useModelBootstrap'
import zh from '@/i18n/zh'
import { router } from '@/router'
import { translate } from '@/services/i18n'
import { useZIndexStore } from '@/stores/zIndex'
import { isMobile, isTauri } from '@/utils'

const SessionRouter: React.FC = () => {
  const { session } = useAuth()
  return <RouterProvider router={router} key={session?.token ?? 'local'} />
}

const ReadyContent: React.FC = () => {
  const { isAuthenticated } = useAuth()
  if ((!isTauri() || isMobile()) && !isAuthenticated) {
    return <LoginScreen />
  }
  return (
    <SyncProvider>
      <SettingsModalProvider>
        <UpdateChecker />
        <SessionRouter />
      </SettingsModalProvider>
    </SyncProvider>
  )
}

const App: React.FC = () => {
  const { state, retry } = useBackend()
  const modelBootstrap = useModelBootstrap(state.status === 'ready')
  const nextZIndex = useZIndexStore((store) => store.nextZIndex)

  useEffect(() => {
    if (!import.meta.env.PROD) {
      return
    }
    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault()
    }
    document.addEventListener('contextmenu', handleContextMenu)
    return () => document.removeEventListener('contextmenu', handleContextMenu)
  }, [])

  useEffect(() => {
    const handleBackspace = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace') {
        return
      }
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
  } else if (modelBootstrap.status === 'error') {
    content = (
      <BootScreen
        status="error"
        error={modelBootstrap.error}
        logPath={state.info?.logPath ?? null}
        onRetry={modelBootstrap.retry}
        retryLabel={translate('boot.retryDownload')}
      />
    )
  } else if (modelBootstrap.status !== 'ready') {
    content = <BootScreen status="models" download={modelBootstrap.download} />
  } else {
    content = (
      <AuthProvider>
        <AppProvider backendInfo={state.info}>
          <ReadyContent />
          <Toaster />
        </AppProvider>
      </AuthProvider>
    )
  }

  return (
    <UiMessagesProvider value={zh}>
      <ZIndexProvider value={nextZIndex}>
        {content}
        <FullscreenLoader />
      </ZIndexProvider>
    </UiMessagesProvider>
  )
}

export default App
