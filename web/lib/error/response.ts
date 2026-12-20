export class ResponseError extends Error {
  constructor(
    readonly message: string,
    readonly statusCode = 400
  ) {
    super(message)
  }
}

export class UnauthorizedResponseError extends ResponseError {
  constructor(message = 'unauthorized') {
    super(message, 401)
  }
}

export const badRequestError = (message: string) => new ResponseError(message)

export const notFoundError = (message: string) => new ResponseError(message, 404)

export const conflictError = (message: string) => new ResponseError(message, 409)

export const duplicateInCollectionError = (kind: string, text: string) => {
  const label = kind === 'sentence' ? '句子' : kind === 'phrase' ? '短语' : '单词'
  return new ResponseError(`当前集合中已存在相同的${label}：「${text}」。`, 409)
}
