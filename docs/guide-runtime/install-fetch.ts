import { getCurrentGuidePreview } from './preview-runtime'

const demoUser = {
  id: 'demo-user',
  name: '演示用户',
  email: null,
  phoneNumber: null,
  avatar: null,
}

const jsonResponse = (data: unknown, status = 200): Response => {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const sceneName = (): string => {
  const runtime = window as Window & { __GUIDE_SCENE__?: string }
  return runtime.__GUIDE_SCENE__ ?? ''
}

const isLoginScene = (): boolean => {
  return sceneName().startsWith('login-')
}

const isAuthedScene = (): boolean => {
  const scene = sceneName()
  return (
    scene === 'sync-confirm' ||
    scene === 'syncing' ||
    scene === 'settings-account' ||
    scene === 'settings-sync'
  )
}

const matchPath = (url: string, suffix: string): boolean => {
  try {
    const parsed = new URL(url, window.location.origin)
    return parsed.pathname === suffix || parsed.pathname.endsWith(suffix)
  } catch {
    return url.includes(suffix)
  }
}

export const installGuideFetch = (): void => {
  const runtime = window as Window & { __GUIDE_FETCH_INSTALLED__?: boolean }
  if (runtime.__GUIDE_FETCH_INSTALLED__) {
    return
  }
  runtime.__GUIDE_FETCH_INSTALLED__ = true
  const originalFetch = window.fetch.bind(window)

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const previewRuntime = window as Window & { __GUIDE_SCENE__?: string }
    const preview = getCurrentGuidePreview()
    const previousScene = previewRuntime.__GUIDE_SCENE__
    if (preview) {
      previewRuntime.__GUIDE_SCENE__ = preview.scene
    }
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url

    try {
      if (matchPath(url, '/api/v1/auth/methods')) {
        return jsonResponse({
          password: true,
          emailOtp: false,
          phoneOtp: true,
          github: false,
        })
      }
      if (matchPath(url, '/api/v1/auth/providers')) {
        return jsonResponse({ github: false })
      }
      if (matchPath(url, '/api/v1/auth/me')) {
        if (isLoginScene() || isAuthedScene()) {
          return jsonResponse(demoUser)
        }
        return jsonResponse({ message: 'unauthorized' }, 401)
      }
      if (matchPath(url, '/api/v1/auth/tokens')) {
        return jsonResponse({ tokens: [] })
      }
      if (matchPath(url, '/api/v1/auth/session-token')) {
        return jsonResponse({ token: 'demo-token' })
      }
      if (url.includes('/api/v1/auth/')) {
        return jsonResponse({})
      }
      return await originalFetch(input, init)
    } finally {
      previewRuntime.__GUIDE_SCENE__ = previousScene
    }
  }
}

export const GUIDE_DEMO_USER = demoUser
