import type React from 'react'
import { Suspense } from 'react'
import { ResourceBreadcrumb } from '@/components/ResourceBreadcrumb'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollectionByShareId } from '@/lib/server/db/queries/app'

interface LayoutProps {
  params: Promise<{
    shareId: string
  }>
  children: React.ReactNode
}

interface ShareBreadcrumbProps {
  params: Promise<{
    shareId: string
  }>
}

const ShareBreadcrumb: React.FC<ShareBreadcrumbProps> = async ({ params }) => {
  const { shareId } = await params
  const session = await getCurrentSession()
  const collection = await queryAppCollectionByShareId(session?.id ?? null, shareId)

  return (
    <ResourceBreadcrumb
      collectionId={collection?.id ?? shareId}
      collectionName={collection?.name ?? null}
    />
  )
}

const Layout: React.FC<LayoutProps> = ({ params, children }) => {
  return (
    <>
      <Suspense fallback={<ResourceBreadcrumb collectionId="" collectionName={null} />}>
        <ShareBreadcrumb params={params} />
      </Suspense>
      {children}
    </>
  )
}

export default Layout
