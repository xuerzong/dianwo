import { createElement } from 'react'
import { Navigate, createHashRouter } from 'react-router-dom'
import { AppShell } from '@/layouts/App'
import CollectionDetailPage from '@/pages/CollectionDetail'
import CollectionsPage from '@/pages/Collections'
import ContentDetailPage from '@/pages/Content/Detail'
import HomePage from '@/pages/Home'
import PracticePage from '@/pages/Practice'
import ReviewPage from '@/pages/Review'
import SentenceEditorPage from '@/pages/Sentences/Editor'
import SettingsPage from '@/pages/Settings'
import SpellingPage from '@/pages/Spelling'
import WordCreatePage from '@/pages/Words/Create'
import WordEditorPage from '@/pages/Words/Editor'

export const router = createHashRouter([
  {
    path: '/',
    element: createElement(AppShell),
    children: [
      { index: true, element: createElement(HomePage) },
      { path: 'collections', element: createElement(CollectionsPage) },
      { path: 'collections/:id', element: createElement(CollectionDetailPage) },
      { path: 'contents/:id', element: createElement(ContentDetailPage) },
      { path: 'words/new', element: createElement(WordCreatePage) },
      { path: 'words/:id/edit', element: createElement(WordEditorPage) },
      { path: 'sentences/new', element: createElement(SentenceEditorPage) },
      { path: 'sentences/:id/edit', element: createElement(SentenceEditorPage) },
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
