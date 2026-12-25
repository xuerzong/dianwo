import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import {
  buildUploadPublicUrl,
  createUploader,
  getUploadTargetId,
  resolveUploadConfig,
  UploadNotConfiguredError,
} from '@dianwo.co/upload'
import { buildCollectionDpkg } from '@/lib/collection-dpkg'
import db from '@/lib/db'
import { queryPublicCollectionPublishStatus } from '@/lib/db/queries/collections'
import { appCollectionPublications } from '@/lib/db/schema'
import { authenticateMcpRequest } from '@/lib/mcp/auth'
import { nowDate } from '@/lib/utils/date'

export const dynamic = 'force-dynamic'

const readPrefix = (): string => {
  const configured = process.env.DPKG_CDN_PREFIX?.trim()
  const value = configured || 'dianwo-english/collections'
  return value.replace(/^\/+|\/+$/g, '')
}

interface UploadedCollection {
  collection_id: string
  name: string
  revision: number
  dpkg_key: string
  manifest_key: string
  url?: string
}

interface FailedCollection {
  collection_id: string
  message: string
}

const handleCron = async (request: Request) => {
  const auth = await authenticateMcpRequest(request)
  if (!auth) {
    return NextResponse.json({ message: '需要 Super Token。' }, { status: 401 })
  }
  if (auth.kind !== 'super') {
    return NextResponse.json({ message: '需要 Super Token。' }, { status: 403 })
  }

  let config
  let uploader
  try {
    config = resolveUploadConfig()
    uploader = createUploader({ config })
  } catch (error) {
    const message =
      error instanceof UploadNotConfiguredError || error instanceof Error
        ? error.message
        : '上传服务未配置。'
    return NextResponse.json({ message }, { status: 503 })
  }
  const uploadTarget = getUploadTargetId(config)

  const collections = await queryPublicCollectionPublishStatus()
  const publishedRows = await db
    .select({
      collectionId: appCollectionPublications.collectionId,
      revision: appCollectionPublications.revision,
      uploadTarget: appCollectionPublications.uploadTarget,
    })
    .from(appCollectionPublications)
  const publishedMap = new Map(
    publishedRows.map((row) => {
      return [row.collectionId, row]
    })
  )
  const prefix = readPrefix()
  const uploaded: UploadedCollection[] = []
  const failed: FailedCollection[] = []
  let skipped = 0

  for (const collection of collections) {
    const published = publishedMap.get(collection.id)
    if (
      published &&
      Number(published.revision) >= collection.revision &&
      published.uploadTarget === uploadTarget
    ) {
      skipped += 1
      continue
    }
    try {
      const dpkg = await buildCollectionDpkg(collection)
      const dpkgKey = `${prefix}/${collection.id}/${dpkg.revision}.dpkg`
      const manifestKey = `${prefix}/${collection.id}/latest.json`
      const encodedFileName = encodeURIComponent(dpkg.fileName).replace(/'/g, '%27')
      const dpkgResult = await uploader.upload({
        key: dpkgKey,
        body: dpkg.json,
        contentType: 'application/vnd.dianwo.dpkg+json; charset=utf-8',
        cacheControl: 'public, max-age=31536000, immutable',
        contentDisposition: `attachment; filename="collection.dpkg"; filename*=UTF-8''${encodedFileName}`,
      })
      const manifest = {
        collection_id: collection.id,
        revision: dpkg.revision,
        name: collection.name,
        color: collection.color,
        file: dpkgKey,
        file_name: dpkg.fileName,
        size: Buffer.byteLength(dpkg.json),
        sha256: createHash('sha256').update(dpkg.json).digest('hex'),
        exported_at: dpkg.payload.exported_at,
      }
      await uploader.upload({
        key: manifestKey,
        body: JSON.stringify(manifest),
        contentType: 'application/json; charset=utf-8',
        cacheControl: 'no-store, no-cache, must-revalidate',
      })
      const now = nowDate()
      await db
        .insert(appCollectionPublications)
        .values({
          collectionId: collection.id,
          revision: dpkg.revision,
          dpkgKey,
          manifestKey,
          uploadTarget,
          publishedAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: appCollectionPublications.collectionId,
          set: {
            revision: dpkg.revision,
            dpkgKey,
            manifestKey,
            uploadTarget,
            publishedAt: now,
            updatedAt: now,
          },
        })
      uploaded.push({
        collection_id: collection.id,
        name: collection.name,
        revision: dpkg.revision,
        dpkg_key: dpkgKey,
        manifest_key: manifestKey,
        url: buildUploadPublicUrl(config, dpkgKey) ?? dpkgResult.url,
      })
    } catch (error) {
      failed.push({
        collection_id: collection.id,
        message: error instanceof Error ? error.message : '上传失败。',
      })
    }
  }

  return NextResponse.json({
    checked: collections.length,
    uploaded,
    skipped,
    failed,
  })
}

export const GET = handleCron
export const POST = handleCron
