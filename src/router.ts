import { createElement } from 'react'
import { Navigate, createHashRouter } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import HomePage from '@/pages/Home'
import LibraryPage from '@/pages/Library'
import PracticePage from '@/pages/Practice'

export const router = createHashRouter([
  {
    path: '/',
    element: createElement(AppShell),
    children: [
      { index: true, element: createElement(HomePage) },
      { path: 'library', element: createElement(LibraryPage) },
      { path: 'practice/:id', element: createElement(PracticePage) },
      {
        path: '*',
        element: createElement(Navigate, { to: '/', replace: true }),
      },
    ],
  },
])
