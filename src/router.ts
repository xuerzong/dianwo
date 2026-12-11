import { createElement } from 'react'
import { Navigate, createHashRouter } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import CollectionsPage from '@/pages/Collections'
import HomePage from '@/pages/Home'
import LibraryPage from '@/pages/Library'
import PracticePage from '@/pages/Practice'
import SentenceEditorPage from '@/pages/SentenceEditor'

export const router = createHashRouter([
  {
    path: '/',
    element: createElement(AppShell),
    children: [
      { index: true, element: createElement(HomePage) },
      { path: 'library', element: createElement(LibraryPage) },
      { path: 'collections', element: createElement(CollectionsPage) },
      { path: 'sentences/new', element: createElement(SentenceEditorPage) },
      { path: 'sentences/:id/edit', element: createElement(SentenceEditorPage) },

      {
        path: '*',
        element: createElement(Navigate, { to: '/', replace: true }),
      },
    ],
  },
  { path: 'practice/:id', element: createElement(PracticePage) },
])
