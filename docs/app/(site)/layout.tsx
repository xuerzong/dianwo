import type React from 'react'
import SiteLayout from '@/layouts/SiteLayout'

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return <SiteLayout>{children}</SiteLayout>
}

export default Layout
