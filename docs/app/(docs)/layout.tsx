import type React from 'react'
import DocsChrome from '@/components/DocsChrome'

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return <DocsChrome>{children}</DocsChrome>
}

export default Layout
