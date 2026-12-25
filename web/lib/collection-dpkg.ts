import { queryCollectionExportData } from '@/lib/db/queries/contents'

export interface CollectionDpkgInfo {
  id: string
  name: string
  color: string
}

export interface CollectionDpkgPayload {
  format: 'dianwo.dpkg'
  version: 1
  exported_at: string
  collection_id: string
  revision: number
  collection: {
    source_id: string
    name: string
    color: string
  }
  contents: Awaited<ReturnType<typeof queryCollectionExportData>>['contents']
}

export interface BuiltCollectionDpkg {
  revision: number
  fileName: string
  payload: CollectionDpkgPayload
  json: string
}

export const sanitizeDpkgFileName = (name: string): string => {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .trim()
    .replace(/\.+$/g, '')
  const base = cleaned || 'collection'
  return base.toLowerCase().endsWith('.dpkg') ? base : `${base}.dpkg`
}

export const buildCollectionDpkg = async (
  collection: CollectionDpkgInfo
): Promise<BuiltCollectionDpkg> => {
  const { revision, contents } = await queryCollectionExportData(collection.id)
  const payload: CollectionDpkgPayload = {
    format: 'dianwo.dpkg',
    version: 1,
    exported_at: new Date().toISOString(),
    collection_id: collection.id,
    revision,
    collection: {
      source_id: collection.id,
      name: collection.name,
      color: collection.color,
    },
    contents,
  }
  return {
    revision,
    fileName: sanitizeDpkgFileName(collection.name),
    payload,
    json: JSON.stringify(payload),
  }
}
