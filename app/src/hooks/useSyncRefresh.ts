import { useEffect } from 'react'

export const useSyncRefresh = (refresh: () => void): void => {
  useEffect(() => {
    const handleSync = () => {
      refresh()
    }
    window.addEventListener('dianwo:sync', handleSync)
    return () => {
      window.removeEventListener('dianwo:sync', handleSync)
    }
  }, [refresh])
}
