import type React from 'react'
import { ResourceBreadcrumb } from '@/components/ResourceBreadcrumb'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollection } from '@/lib/db/queries/app'
import { queryUserById } from '@/lib/db/queries/user'
import { formatDisplayUserName } from '@/lib/utils/display'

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
  const ownerId = collection?.owner_id ?? ''
  const owner = ownerId ? await queryUserById(ownerId) : null
  const author = ownerId
    ? { id: ownerId, name: formatDisplayUserName(owner?.name, ownerId) }
    : { id: '', name: 'Dianwo 英语' }

  return (
    <>
      <ResourceBreadcrumb
        collectionId={id}
        collectionName={collection?.name ?? null}
        author={author}
      />
      {children}
    </>
  )
}

export default Layout
