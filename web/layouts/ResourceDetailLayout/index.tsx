import type React from 'react'
import { ResourceBreadcrumb } from '@/components/ResourceBreadcrumb'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollection } from '@/lib/server/db/queries/app'

interface LayoutProps {
  params: Promise<{
    id: string
  }>
  children: React.ReactNode
}

const Layout: React.FC<LayoutProps> = async ({ params, children }) => {
  const { id } = await params
  const session = await getCurrentSession()
  const collection = await queryAppCollection(session?.id ?? null, id)

  return (
    <>
      <ResourceBreadcrumb collectionId={id} collectionName={collection?.name ?? null} />
      {children}
    </>
  )
}

export default Layout
