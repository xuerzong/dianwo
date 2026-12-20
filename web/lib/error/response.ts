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
