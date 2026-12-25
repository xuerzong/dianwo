import type { SyncLogEntry } from '@/types'

const STORAGE_KEY = 'dianwo.sync.logs.v1'
const MAX_LOG_ENTRIES = 30
const listeners = new Set<() => void>()
let cachedLogs: SyncLogEntry[] | null = null

const isSyncLogEntry = (value: unknown): value is SyncLogEntry => {
  if (!value || typeof value !== 'object') {
    return false
  }
  const entry = value as Partial<SyncLogEntry>
  return (
    typeof entry.id === 'string' &&
    (entry.status === 'success' || entry.status === 'error') &&
    typeof entry.startedAt === 'string' &&
    typeof entry.finishedAt === 'string' &&
    typeof entry.durationMs === 'number' &&
    typeof entry.baseUrl === 'string' &&
    Array.isArray(entry.logs)
  )
}

const readSyncLogs = (): SyncLogEntry[] => {
  if (cachedLogs !== null) {
    return cachedLogs
  }
  if (typeof window === 'undefined') {
    cachedLogs = []
    return cachedLogs
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      cachedLogs = []
      return cachedLogs
    }
    const parsed: unknown = JSON.parse(raw)
    cachedLogs = Array.isArray(parsed)
      ? parsed.filter(isSyncLogEntry).slice(0, MAX_LOG_ENTRIES)
      : []
  } catch {
    cachedLogs = []
  }
  return cachedLogs
}

const writeSyncLogs = (entries: SyncLogEntry[]): void => {
  cachedLogs = entries.slice(0, MAX_LOG_ENTRIES)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedLogs))
    } catch {
      // Ignore storage failures; logs remain available for the current session.
    }
  }
  listeners.forEach((listener) => {
    listener()
  })
}

export const listSyncLogs = (): SyncLogEntry[] => {
  return readSyncLogs()
}

export const addSyncLog = (entry: SyncLogEntry): void => {
  writeSyncLogs([entry, ...readSyncLogs()])
}

export const clearSyncLogs = (): void => {
  writeSyncLogs([])
}

export const subscribeSyncLogs = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
