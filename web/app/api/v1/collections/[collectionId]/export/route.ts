import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { buildUploadPublicUrl, getUploadTargetId, resolveUploadConfig } from '@dianwo.co/upload'
import { buildCollectionDpkg, sanitizeDpkgFileName } from '@/lib/collection-dpkg'
import db from '@/lib/db'
import { appCollectionPublications } from '@/lib/db/schema'
import { queryAppCollection } from '@/lib/db/queries/app'
import { queryCollectionCurrentRevision } from '@/lib/db/queries/contents'

export const dynamic = 'force-dynamic'

interface ExportRouteProps {
  params: Promise<{
    collectionId: string
  }>
}

const handleGet = async (request: Request, props: ExportRouteProps) => {
  const { collectionId } = await props.params
  const collection = await queryAppCollection(null, collectionId)
  if (!collection || collection.owner_id || collection.visibility !== 'public') {
    return NextResponse.json({ message: '集合不存在或未公开。' }, { status: 404 })
  }

  const currentRevision = await queryCollectionCurrentRevision(collection.id)
  const [publication] = await db
    .select({
      revision: appCollectionPublications.revision,
      dpkgKey: appCollectionPublications.dpkgKey,
      uploadTarget: appCollectionPublications.uploadTarget,
    })
    .from(appCollectionPublications)
    .where(eq(appCollectionPublications.collectionId, collection.id))
    .limit(1)

  if (publication && Number(publication.revision) >= currentRevision) {
    try {
      const config = resolveUploadConfig()
      if (publication.uploadTarget === getUploadTargetId(config)) {
        const url = buildUploadPublicUrl(config, publication.dpkgKey)
        if (url) {
          const fileName = sanitizeDpkgFileName(collection.name)
          if (request.headers.get('accept')?.includes('application/json')) {
            return NextResponse.json({
              url,
              file_name: fileName,
            })
          }
          return new NextResponse(null, {
            status: 302,
            headers: {
              Location: url,
              'Cache-Control': 'no-store',
            },
          })
        }
      }
    } catch {
      // Fall back to dynamic export when CDN is not configured.
    }
  }

  const dpkg = await buildCollectionDpkg(collection)
  const encodedFileName = encodeURIComponent(dpkg.fileName).replace(/'/g, '%27')
  return new Response(dpkg.json, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.dianwo.dpkg+json; charset=utf-8',
      'Content-Disposition': `attachment; filename="collection.dpkg"; filename*=UTF-8''${encodedFileName}`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export const GET = handleGet
