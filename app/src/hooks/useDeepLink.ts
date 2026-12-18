import { useEffect } from 'react'
import { listen } from '@tauri-apps/api/event'
import { useNavigate } from 'react-router-dom'
import { deepLinkApi } from '@/api/client'
import type { DeepLinkPayload } from '@/types'

export const useDeepLink = (): void => {
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    const handlePayload = (payload: DeepLinkPayload): void => {
      if (!active || !payload.route) {
        return
      }
      navigate(payload.route)
    }

    const unlistenPromise = listen<DeepLinkPayload>('deep-link', (event) => {
      handlePayload(event.payload)
      deepLinkApi.takePending().catch(() => undefined)
    })

    deepLinkApi
      .takePending()
      .then((payloads) => {
        for (const payload of payloads) {
          handlePayload(payload)
        }
      })
      .catch(() => undefined)

    return () => {
      active = false
      unlistenPromise.then((unlisten) => unlisten()).catch(() => undefined)
    }
  }, [navigate])
}
