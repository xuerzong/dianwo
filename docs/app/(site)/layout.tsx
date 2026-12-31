import type React from 'react'
import DocsChrome from '@/components/DocsChrome'
import SiteLayout from '@/layouts/SiteLayout'

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <DocsChrome>
      <SiteLayout>{children}</SiteLayout>
    </DocsChrome>
  )
}

export default Layout
