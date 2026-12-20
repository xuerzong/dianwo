export interface JoinCollectionResult {
  collection_id: string
  joined: boolean
  already_joined: boolean
}

interface BaseResponse<T> {
  code: number
  message?: string
  data?: T
}

export class CollectionRequestError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'CollectionRequestError'
    this.status = status
  }
}

export const joinPublicCollection = async (collectionId: string): Promise<JoinCollectionResult> => {
  const response = await fetch(`/api/v1/collections/${encodeURIComponent(collectionId)}/join`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
    },
  })
  let payload: BaseResponse<JoinCollectionResult> | null = null
  try {
    payload = (await response.json()) as BaseResponse<JoinCollectionResult>
  } catch {
    payload = null
  }
  if (!response.ok || !payload || payload.code !== 0 || !payload.data) {
    throw new CollectionRequestError(
      payload?.message || `请求失败（${response.status}）`,
      response.status
    )
  }
  return payload.data
}

export interface CreateCollectionInput {
  name: string
  color?: string
  visibility?: 'private' | 'public'
}

export interface CreatedCollection {
  id: string
  name: string
  color: string
  visibility: 'private' | 'public'
}

export interface UpdateCollectionInput {
  name?: string
  color?: string
  visibility?: 'private' | 'public'
}

const parseCollectionResponse = async (response: Response): Promise<CreatedCollection> => {
  let payload: BaseResponse<CreatedCollection> | null = null
  try {
    payload = (await response.json()) as BaseResponse<CreatedCollection>
  } catch {
    payload = null
  }
  if (!response.ok || !payload || payload.code !== 0 || !payload.data) {
    throw new CollectionRequestError(
      payload?.message || `请求失败（${response.status}）`,
      response.status
    )
  }
  return payload.data
}

export const createCollection = async (
  input: CreateCollectionInput
): Promise<CreatedCollection> => {
  const response = await fetch('/api/v1/collections', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  return parseCollectionResponse(response)
}

export const updateCollection = async (
  collectionId: string,
  input: UpdateCollectionInput
): Promise<CreatedCollection> => {
  const response = await fetch(`/api/v1/collections/${encodeURIComponent(collectionId)}`, {
    method: 'PATCH',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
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
  let payload: BaseResponse<null> | null = null
  try {
    payload = (await response.json()) as BaseResponse<null>
  } catch {
    payload = null
  }
  if (!response.ok || (payload && payload.code !== 0)) {
    throw new CollectionRequestError(
      payload?.message || `请求失败（${response.status}）`,
      response.status
    )
  }
}
