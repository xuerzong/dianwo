import { withAuthHandler } from '@/lib/middleware/auth'
import { withBaseHandler } from '@/lib/middleware/base'
import {
  closeAppCollectionShare,
  createAppCollectionShare,
  resetAppCollectionShare,
} from '@/lib/db/mutations/app'
import { readRouteParam } from '@/lib/http'

export const POST = withBaseHandler(
  withAuthHandler(async (_request, props) => {
    const userId = props.user.id
    const collectionId = readRouteParam((await props.params).collectionId)
    return createAppCollectionShare(userId, collectionId)
  })
)

export const PUT = withBaseHandler(
  withAuthHandler(async (_request, props) => {
    const userId = props.user.id
    const collectionId = readRouteParam((await props.params).collectionId)
    return resetAppCollectionShare(userId, collectionId)
  })
)

export const DELETE = withBaseHandler(
  withAuthHandler(async (_request, props) => {
    const userId = props.user.id
    const collectionId = readRouteParam((await props.params).collectionId)
    return closeAppCollectionShare(userId, collectionId)
  })
)
