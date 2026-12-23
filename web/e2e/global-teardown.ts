import pg from 'pg'
import { loadWebEnv } from './env'

const E2E_EMAIL_PATTERN = 'e2e-%@example.com'

const globalTeardown = async (): Promise<void> => {
  loadWebEnv()
  const databaseUrl = process.env.DATABASE_URL?.trim()
  if (!databaseUrl) {
    return
  }

  const client = new pg.Client({ connectionString: databaseUrl })
  await client.connect()
  try {
    await client.query(
      `
        DELETE FROM app_collections
        WHERE id IN (
          SELECT collection_id
          FROM app_collections_to_users
          WHERE role = 'owner'
            AND user_id IN (
              SELECT id FROM users WHERE email LIKE $1
            )
        )
      `,
      [E2E_EMAIL_PATTERN]
    )
    await client.query('DELETE FROM users WHERE email LIKE $1', [E2E_EMAIL_PATTERN])
  } finally {
    await client.end()
  }
}

export default globalTeardown
