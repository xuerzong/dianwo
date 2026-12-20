import { ulid } from 'ulid'

export const createId = (prefix: string) => {
  return `${prefix}_${ulid()}`
}
