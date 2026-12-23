import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const loadWebEnv = (): void => {
  const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../.env')
  let text = ''
  try {
    text = readFileSync(envPath, 'utf8')
  } catch {
    return
  }

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) {
      continue
    }
    const separator = line.indexOf('=')
    if (separator <= 0) {
      continue
    }
    const key = line.slice(0, separator).trim()
    const value = line.slice(separator + 1).trim()
    if (!process.env[key]) {
      process.env[key] = value
    }
  }
}
