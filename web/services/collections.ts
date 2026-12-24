import {
  AppCollectionResponseData,
  CreateCollectionFormData,
  JoinCollectionResponseData,
  UpdateAppCollectionRequestData,
  apiEnvelope,
  parseSchema,
} from '@/lib/schemas'
import { readJsonPayload } from '@/lib/client-http'

export type JoinCollectionResult = JoinCollectionResponseData
export type CreateCollectionInput = CreateCollectionFormData
export type CreatedCollection = AppCollectionResponseData
export type UpdateCollectionInput = UpdateAppCollectionRequestData

export class CollectionRequestError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'CollectionRequestError'
    this.status = status
  }
}

const parseEnvelope = <T>(schema: Parameters<typeof apiEnvelope>[0], response: Response, payload: unknown) => {
  const parsed = apiEnvelope(schema).safeParse(payload)
  if (!response.ok || !parsed.success || parsed.data.code !== 0 || parsed.data.data === undefined) {
    throw new CollectionRequestError(
      (parsed.success ? parsed.data.message : undefined) || `请求失败（${response.status}）`,
      response.status
    )
  }
  return parsed.data.data as T
}

const requestCollection = async (
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<Response> => {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  return fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
}

export const joinPublicCollection = async (collectionId: string): Promise<JoinCollectionResult> => {
  const response = await requestCollection(
    `/api/v1/collections/${encodeURIComponent(collectionId)}/join`,
    { method: 'POST' }
  )
  return parseEnvelope<JoinCollectionResult>(
    JoinCollectionResponseData,
    response,
    await readJsonPayload(response)
  )
}

const parseCollectionResponse = async (response: Response): Promise<CreatedCollection> => {
  return parseEnvelope<CreatedCollection>(
    AppCollectionResponseData,
    response,
    await readJsonPayload(response)
  )
}

export const createCollection = async (
  input: CreateCollectionInput
): Promise<CreatedCollection> => {
  const parsed = parseSchema(CreateCollectionFormData, input)
  const response = await requestCollection('/api/v1/collections', {
    method: 'POST',
    body: parsed,
  })
  return parseCollectionResponse(response)
}

export const joinCollection = async (collectionId: string): Promise<CreatedCollection> => {
  const response = await requestCollection(
    `/api/v1/collections/${encodeURIComponent(collectionId)}/fork`,
    { method: 'POST' }
  )
  return parseCollectionResponse(response)
}

export const shareCollection = async (collectionId: string): Promise<CreatedCollection> => {
  const response = await requestCollection(
    `/api/v1/collections/${encodeURIComponent(collectionId)}/share`,
    { method: 'POST' }
  )
  return parseCollectionResponse(response)
}

export const resetCollectionShare = async (collectionId: string): Promise<CreatedCollection> => {
  const response = await requestCollection(
    `/api/v1/collections/${encodeURIComponent(collectionId)}/share`,
    { method: 'PUT' }
  )
  return parseCollectionResponse(response)
}

export const unshareCollection = async (collectionId: string): Promise<CreatedCollection> => {
  const response = await requestCollection(
    `/api/v1/collections/${encodeURIComponent(collectionId)}/share`,
    { method: 'DELETE' }
  )
  return parseCollectionResponse(response)
}

export const updateCollection = async (
  collectionId: string,
  input: UpdateCollectionInput
): Promise<CreatedCollection> => {
  const parsed = parseSchema(UpdateAppCollectionRequestData, input)
  const response = await requestCollection(`/api/v1/collections/${encodeURIComponent(collectionId)}`, {
    method: 'PATCH',
    body: parsed,
  })
  return parseCollectionResponse(response)
}

export const deleteCollection = async (collectionId: string): Promise<void> => {
  const response = await requestCollection(
    `/api/v1/collections/${encodeURIComponent(collectionId)}`,
    { method: 'DELETE' }
  )
  const payload = await readJsonPayload(response)
  const parsed = apiEnvelope(AppCollectionResponseData.nullable()).safeParse(payload)
  if (!response.ok || (parsed.success && parsed.data.code !== 0)) {
    throw new CollectionRequestError(
      (parsed.success ? parsed.data.message : undefined) || `请求失败（${response.status}）`,
      response.status
    )
  }
}
