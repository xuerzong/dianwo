import { drizzle } from 'drizzle-orm/node-postgres'

const createDb = () => {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured')
  }
  return drizzle({
    connection: {
      connectionString,
    },
  })
}

export type AppDatabase = ReturnType<typeof createDb>

const globalForDb = globalThis as unknown as {
  __dianwoWebDb?: AppDatabase
}

export const getDb = (): AppDatabase => {
  if (!globalForDb.__dianwoWebDb) {
    globalForDb.__dianwoWebDb = createDb()
  }
  return globalForDb.__dianwoWebDb
}

const db = new Proxy({} as AppDatabase, {
  get: (_target, property) => {
    const instance = getDb()
    const value = Reflect.get(instance, property, instance)
    if (typeof value === 'function') {
      return value.bind(instance)
    }
    return value
  },
})

export default db
