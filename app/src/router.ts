import { createElement } from 'react'
import { Navigate, createHashRouter } from 'react-router-dom'
import { AppShell } from '@/layouts/App'
import CollectionDetailPage from '@/pages/CollectionDetail'
import CollectionsPage from '@/pages/Collections'
import ContentDetailPage from '@/pages/Content/Detail'
import ContentNewPage from '@/pages/Content/New'
import HomePage from '@/pages/Home'
import PracticePage from '@/pages/Practice'
import ReviewPage from '@/pages/Review'
import SettingsPage from '@/pages/Settings'
import SpellingPage from '@/pages/Spelling'

export const router = createHashRouter([
  {
    path: '/',
    element: createElement(AppShell),
    children: [
      { index: true, element: createElement(HomePage) },
      { path: 'collections', element: createElement(CollectionsPage) },
      { path: 'collections/:id', element: createElement(CollectionDetailPage) },
      { path: 'contents/new', element: createElement(ContentNewPage) },
      { path: 'contents/:id/edit', element: createElement(ContentNewPage) },
      { path: 'contents/:id', element: createElement(ContentDetailPage) },
      { path: 'settings', element: createElement(SettingsPage) },

      {
        path: '*',
        element: createElement(Navigate, { to: '/', replace: true }),
      },
    ],
  },
  { path: 'practice/:id', element: createElement(PracticePage) },
  { path: 'review', element: createElement(ReviewPage) },
  { path: 'spell', element: createElement(SpellingPage) },
])
