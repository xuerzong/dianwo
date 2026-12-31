export const installGuideTauri = (): void => {
  if (typeof window === 'undefined') {
    return
  }
  const runtime = window as Window & { __TAURI_INTERNALS__?: Record<string, never> }
  runtime.__TAURI_INTERNALS__ = {}
}
