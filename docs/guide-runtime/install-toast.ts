import { toast } from 'sonner'
import { getGuideInvokePreview } from './preview-runtime'

const TOAST_METHODS = ['success', 'error', 'info', 'warning', 'message', 'loading'] as const

export const installGuideToast = (): void => {
  const runtime = window as Window & { __GUIDE_TOAST_INSTALLED__?: boolean }
  if (runtime.__GUIDE_TOAST_INSTALLED__) {
    return
  }
  runtime.__GUIDE_TOAST_INSTALLED__ = true

  const originalToast = toast.bind(toast)
  const patched = ((message: Parameters<typeof toast>[0], data?: Parameters<typeof toast>[1]) => {
    const preview = getGuideInvokePreview()
    if (!preview) {
      return originalToast(message, data)
    }
    return originalToast(message, { ...data, toasterId: preview.id })
  }) as typeof toast

  for (const method of TOAST_METHODS) {
    const original = toast[method].bind(toast)
    patched[method] = ((message, data) => {
      const preview = getGuideInvokePreview()
      if (!preview) {
        return original(message, data)
      }
      return original(message, { ...data, toasterId: preview.id })
    }) as (typeof toast)[typeof method]
  }

  patched.custom = toast.custom.bind(toast)
  patched.promise = toast.promise.bind(toast)
  patched.dismiss = toast.dismiss.bind(toast)
  patched.getHistory = toast.getHistory.bind(toast)
  patched.getToasts = toast.getToasts.bind(toast)

  Object.assign(toast, patched)
}
