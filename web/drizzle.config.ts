import { defineConfig } from 'drizzle-kit'

if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile()
  } catch {
    // Fall back to environment variables when .env is absent.
  }
}

const databaseUrl = process.env.DATABASE_URL?.trim()
if (!databaseUrl) {
  throw new Error('DATABASE_URL is empty!!!')
}

export default defineConfig({
  out: './drizzle',
  schema: './lib/db/schema.ts',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
})
