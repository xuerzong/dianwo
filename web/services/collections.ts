import {
  AppCollectionResponseData,
  CreateCollectionFormData,
  JoinCollectionResponseData,
  UpdateAppCollectionRequestData,
  apiEnvelope,
  parseSchema,
} from '@/lib/schemas'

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

const readPayload = async (response: Response): Promise<unknown> => {
  try {
    return await response.json()
  } catch {
    return null
  }
}

export const joinPublicCollection = async (collectionId: string): Promise<JoinCollectionResult> => {
  const response = await fetch(`/api/v1/collections/${encodeURIComponent(collectionId)}/join`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
    },
  })
  return parseEnvelope<JoinCollectionResult>(
    JoinCollectionResponseData,
    response,
    await readPayload(response)
  )
}

const parseCollectionResponse = async (response: Response): Promise<CreatedCollection> => {
  return parseEnvelope<CreatedCollection>(
    AppCollectionResponseData,
    response,
    await readPayload(response)
  )
}

export const createCollection = async (
  input: CreateCollectionInput
): Promise<CreatedCollection> => {
  const parsed = parseSchema(CreateCollectionFormData, input)
  const response = await fetch('/api/v1/collections', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(parsed),
  })
  return parseCollectionResponse(response)
}

export const joinCollection = async (collectionId: string): Promise<CreatedCollection> => {
  const response = await fetch(`/api/v1/collections/${encodeURIComponent(collectionId)}/fork`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
    },
  })
  return parseCollectionResponse(response)
}

export const shareCollection = async (collectionId: string): Promise<CreatedCollection> => {
  const response = await fetch(`/api/v1/collections/${encodeURIComponent(collectionId)}/share`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
    },
  })
  return parseCollectionResponse(response)
}

export const updateCollection = async (
  collectionId: string,
  input: UpdateCollectionInput
): Promise<CreatedCollection> => {
  const parsed = parseSchema(UpdateAppCollectionRequestData, input)
  const response = await fetch(`/api/v1/collections/${encodeURIComponent(collectionId)}`, {
    method: 'PATCH',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(parsed),
  })
  return parseCollectionResponse(response)
}

export const deleteCollection = async (collectionId: string): Promise<void> => {
  const response = await fetch(`/api/v1/collections/${encodeURIComponent(collectionId)}`, {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
    },
  })
  const payload = await readPayload(response)
  const parsed = apiEnvelope(AppCollectionResponseData.nullable()).safeParse(payload)
  if (!response.ok || (parsed.success && parsed.data.code !== 0)) {
    throw new CollectionRequestError(
      (parsed.success ? parsed.data.message : undefined) || `请求失败（${response.status}）`,
      response.status
    )
  }
}
