import type React from 'react'
import { source } from '@/lib/source'
import { DocsLayout } from 'fumadocs-ui/layouts/docs'
import { baseOptions } from '@/lib/layout.shared'

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <DocsLayout tree={source.getPageTree()} sidebar={{ defaultOpenLevel: 1 }} {...baseOptions()}>
      {children}
    </DocsLayout>
  )
}

export default Layout
