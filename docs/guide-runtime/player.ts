import type { GuideScene } from './scenes'
import { getCurrentGuidePreview } from './preview-runtime'

const sleep = (ms: number): Promise<void> => {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export const installGuideFocusGuard = (): void => {
  const runtime = window as Window & { __GUIDE_FOCUS_GUARD__?: boolean }
  if (runtime.__GUIDE_FOCUS_GUARD__) {
    return
  }
  runtime.__GUIDE_FOCUS_GUARD__ = true
  const originalFocus = HTMLElement.prototype.focus
  HTMLElement.prototype.focus = function focusWithoutScroll(options?: FocusOptions) {
    if (this.closest('[data-guide-preview]')) {
      return originalFocus.call(this, { ...options, preventScroll: true })
    }
    return originalFocus.call(this, options)
  }
  const originalScrollIntoView = HTMLElement.prototype.scrollIntoView
  HTMLElement.prototype.scrollIntoView = function scrollIntoViewWithoutParentJump(
    arg?: boolean | ScrollIntoViewOptions
  ) {
    if (this.closest('[data-guide-preview]')) {
      if (typeof arg === 'object') {
        return originalScrollIntoView.call(this, { ...arg, block: 'nearest', inline: 'nearest' })
      }
      return originalScrollIntoView.call(this, { block: 'nearest', inline: 'nearest' })
    }
    if (typeof arg === 'boolean' || arg == null) {
      return originalScrollIntoView.call(this, arg)
    }
    return originalScrollIntoView.call(this, arg)
  }
}

export const installGuideKeyboardIsolation = (): void => {
  const runtime = window as Window & { __GUIDE_KEYBOARD_ISOLATION__?: boolean }
  if (runtime.__GUIDE_KEYBOARD_ISOLATION__) {
    return
  }
  runtime.__GUIDE_KEYBOARD_ISOLATION__ = true
  const originalAdd = EventTarget.prototype.addEventListener
  EventTarget.prototype.addEventListener = function addGuideListener(type, listener, options) {
    if (
      (type === 'keydown' || type === 'keyup') &&
      (this === document || this === window) &&
      typeof listener === 'function'
    ) {
      const ownerRoot = getCurrentGuidePreview()?.root ?? null
      if (ownerRoot) {
        const wrapped = (event: Event) => {
          const keyboardEvent = event as KeyboardEvent & { __guideRoot?: HTMLElement }
          if (keyboardEvent.__guideRoot) {
            if (keyboardEvent.__guideRoot !== ownerRoot) {
              return
            }
            listener.call(this, event)
            return
          }
          const target = event.target
          if (target instanceof Node && ownerRoot.contains(target)) {
            listener.call(this, event)
          }
        }
        return originalAdd.call(this, type, wrapped, options)
      }
    }
    return originalAdd.call(this, type, listener, options)
  }
}

export const waitForGuideReady = async (
  scene: GuideScene,
  root: ParentNode,
  timeout = 4000,
  isCancelled?: () => boolean
): Promise<void> => {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (isCancelled?.()) {
      return
    }
    if (root instanceof HTMLElement && !root.isConnected) {
      return
    }
    const text = root instanceof Document ? root.body.innerText : (root as HTMLElement).innerText
    if (scene.login) {
      if (text.includes('登录') || text.includes('账号')) {
        await sleep(80)
        return
      }
    } else if (root.querySelector('button, a, input, textarea')) {
      await sleep(80)
      return
    }
    await sleep(40)
  }
}
