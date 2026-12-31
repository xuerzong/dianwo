import type React from 'react'
import { Suspense, lazy, useState } from 'react'
import {
  Navigate,
  Outlet,
  RouterProvider,
  createMemoryRouter,
  type RouteObject,
} from 'react-router-dom'
import { Toaster, UiMessagesProvider, ZIndexProvider } from '@dianwo.co/ui'
import { AppProvider } from '../../app/src/context/AppContext'
import { AuthProvider } from '../../app/src/context/AuthContext'
import { EmbedProvider } from '../../app/src/context/EmbedContext'
import { SettingsModalProvider } from '../../app/src/context/SettingsModalContext'
import { SyncProvider } from '../../app/src/context/SyncContext'
import zh from '../../app/src/i18n/zh'
import { AppShell } from '../../app/src/layouts/App'
import { useZIndexStore } from '../../app/src/stores/zIndex'
import type { BackendInfo } from '../../app/src/types'

const HomePage = lazy(() => import('../../app/src/pages/Home'))
const CollectionsPage = lazy(() => import('../../app/src/pages/Collections'))
const CollectionDetailPage = lazy(() => import('../../app/src/pages/CollectionDetail'))
const ContentNewPage = lazy(() => import('../../app/src/pages/Content/New'))
const ContentDetailPage = lazy(() => import('../../app/src/pages/Content/Detail'))
const PracticePage = lazy(() => import('../../app/src/pages/Practice'))
const ReviewPage = lazy(() => import('../../app/src/pages/Review'))
const SpellingPage = lazy(() => import('../../app/src/pages/Spelling'))

const ShotPage: React.FC<React.PropsWithChildren> = ({ children }) => {
  return <Suspense fallback={null}>{children}</Suspense>
}

const shotRoutes: RouteObject[] = [
  {
    element: (
      <SettingsModalProvider>
        <Outlet />
      </SettingsModalProvider>
    ),
    children: [
      {
        path: '/',
        element: <AppShell />,
        children: [
          {
            index: true,
            element: (
              <ShotPage>
                <HomePage />
              </ShotPage>
            ),
          },
          {
            path: 'collections',
            element: (
              <ShotPage>
                <CollectionsPage />
              </ShotPage>
            ),
          },
          {
            path: 'collections/:id',
            element: (
              <ShotPage>
                <CollectionDetailPage />
              </ShotPage>
            ),
          },
          {
            path: 'contents/new',
            element: (
              <ShotPage>
                <ContentNewPage />
              </ShotPage>
            ),
          },
          {
            path: 'contents/:id/edit',
            element: (
              <ShotPage>
                <ContentNewPage />
              </ShotPage>
            ),
          },
          {
            path: 'contents/:id',
            element: (
              <ShotPage>
                <ContentDetailPage />
              </ShotPage>
            ),
          },
          {
            path: '*',
            element: <Navigate to="/" replace />,
          },
        ],
      },
      {
        path: 'practice/:id',
        element: (
          <ShotPage>
            <PracticePage />
          </ShotPage>
        ),
      },
      {
        path: 'review',
        element: (
          <ShotPage>
            <ReviewPage />
          </ShotPage>
        ),
      },
      {
        path: 'spell',
        element: (
          <ShotPage>
            <SpellingPage />
          </ShotPage>
        ),
      },
    ],
  },
]

interface GuideShotAppProps {
  initialPath: string
  themeRoot: HTMLElement | null
  toasterId: string
  backendInfo: BackendInfo | null
}

const ShotRouter: React.FC<{ initialPath: string }> = ({ initialPath }) => {
  const [router] = useState(() =>
    createMemoryRouter(shotRoutes, {
      initialEntries: [initialPath],
    })
  )
  return <RouterProvider router={router} />
}

const GuideShotApp: React.FC<GuideShotAppProps> = ({
  initialPath,
  themeRoot,
  toasterId,
  backendInfo,
}) => {
  const nextZIndex = useZIndexStore((store) => store.nextZIndex)

  return (
    <EmbedProvider embedded themeRoot={themeRoot}>
      <UiMessagesProvider value={zh}>
        <ZIndexProvider value={nextZIndex}>
          <AuthProvider>
            <AppProvider backendInfo={backendInfo}>
              <SyncProvider>
                <ShotRouter initialPath={initialPath} />
                <Toaster id={toasterId} />
              </SyncProvider>
            </AppProvider>
          </AuthProvider>
        </ZIndexProvider>
      </UiMessagesProvider>
    </EmbedProvider>
  )
}

export default GuideShotApp
