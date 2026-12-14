import { createElement } from 'react'
import { Navigate, createHashRouter } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import CollectionDetailPage from '@/pages/CollectionDetail'
import CollectionsPage from '@/pages/Collections'
import HomePage from '@/pages/Home'
import PracticePage from '@/pages/Practice'
import ReviewPage from '@/pages/Review'
import SentenceDetailPage from '@/pages/Sentences/Detail'
import SentenceEditorPage from '@/pages/Sentences/Editor'
import SpellingPage from '@/pages/Spelling'
import WordDetailPage from '@/pages/Words/Detail'
import WordEditorPage from '@/pages/Words/Editor'

export const router = createHashRouter([
  {
    path: '/',
    element: createElement(AppShell),
    children: [
      { index: true, element: createElement(HomePage) },
      { path: 'collections', element: createElement(CollectionsPage) },
      { path: 'collections/:id', element: createElement(CollectionDetailPage) },
      { path: 'words/new', element: createElement(WordEditorPage) },
      { path: 'words/:id/edit', element: createElement(WordEditorPage) },
      { path: 'words/:id', element: createElement(WordDetailPage) },
      { path: 'sentences/new', element: createElement(SentenceEditorPage) },
      { path: 'sentences/:id/edit', element: createElement(SentenceEditorPage) },
      { path: 'sentences/:id', element: createElement(SentenceDetailPage) },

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
