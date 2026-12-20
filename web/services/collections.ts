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
