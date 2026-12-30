import type { Metadata } from 'next'
import type React from 'react'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { Loader } from '@dianwo.co/ui/loader'
import { ShareCollectionView } from '@/components/ShareCollectionView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollectionByShareId, queryHasJoinedCollection } from '@/lib/db/queries/app'
import { queryUserById } from '@/lib/db/queries/user'
import { formatDisplayUserName } from '@/lib/utils/display'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '分享集合 — Dianwo 英语',
  description: '查看分享的英语学习集合。',
}

interface SharePageProps {
  params: Promise<{
    shareId: string
  }>
}

const SharePageContent: React.FC<SharePageProps> = async ({ params }) => {
  const { shareId } = await params
  const session = await getCurrentSession()
  const collection = await queryAppCollectionByShareId(session?.id ?? null, shareId)
  if (!collection) {
    notFound()
  }

  const joined = session
    ? collection.editable || (await queryHasJoinedCollection(session.id, collection.id))
    : false
  const owner = collection.owner_id ? await queryUserById(collection.owner_id) : null
  const ownerName = collection.owner_id
    ? formatDisplayUserName(owner?.name, collection.owner_id)
    : 'Dianwo'
  return <ShareCollectionView collection={collection} ownerName={ownerName} joined={joined} />
}

const Page: React.FC<SharePageProps> = (props) => {
  return (
    <Suspense fallback={<Loader />}>
      <SharePageContent {...props} />
    </Suspense>
  )
}

export default Page
