import type { GuideMarkTarget, GuideSceneAction } from './scenes'
import { getGuidePreviewFromNode, rememberGuidePreview } from './preview-runtime'

export interface GuideActionRuntime {
  isCancelled?: () => boolean
  root?: ParentNode
}

const queryRoot = (runtime?: GuideActionRuntime): ParentNode => {
  return runtime?.root ?? document
}

const sleep = (ms: number): Promise<void> => {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

const isVisible = (element: Element): boolean => {
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

const normalizeGuideText = (value: string): string => {
  return value.replace(/\s+/g, '')
}

const guideText = (element: Element): string => {
  return normalizeGuideText(element.textContent ?? '')
}

const pickGuideMatch = (
  elements: Element[],
  needle: string,
  mode: 'exact' | 'prefix' | 'includes'
): HTMLElement | null => {
  const matched = elements.filter((element) => {
    if (!(element instanceof HTMLElement) || !isVisible(element)) {
      return false
    }
    const text = guideText(element)
    if (!text) {
      return false
    }
    if (mode === 'exact') {
      return text === needle
    }
    if (mode === 'prefix') {
      return text.startsWith(needle)
    }
    return text.includes(needle)
  })
  matched.sort((left, right) => {
    const textDiff = guideText(left).length - guideText(right).length
    if (textDiff !== 0) {
      return textDiff
    }
    const leftRect = left.getBoundingClientRect()
    const rightRect = right.getBoundingClientRect()
    return leftRect.width * leftRect.height - rightRect.width * rightRect.height
  })
  const best = matched[0]
  if (best instanceof HTMLElement) {
    return best
  }
  return null
}

export const findGuideTarget = (
  target: GuideMarkTarget | GuideSceneAction,
  root: ParentNode = document
): HTMLElement | null => {
  if (target.selector) {
    const matched = Array.from(root.querySelectorAll(target.selector)).find((element) => isVisible(element))
    if (matched instanceof HTMLElement) {
      return matched
    }
    if (matched instanceof SVGElement) {
      return matched as unknown as HTMLElement
    }
  }
  if (target.placeholder) {
    const matched = Array.from(root.querySelectorAll('input, textarea')).find((element) => {
      return element.getAttribute('placeholder') === target.placeholder && isVisible(element)
    })
    if (matched instanceof HTMLElement) {
      return matched
    }
  }
  if (target.text) {
    const needle = normalizeGuideText(target.text)
    const preferred = Array.from(root.querySelectorAll('button, a, [role="tab"], [role="menuitem"], label'))
    const nodes = Array.from(
      root.querySelectorAll('button, a, label, span, div, p, h1, h2, h3, strong, li, td')
    )
    return (
      pickGuideMatch(preferred, needle, 'exact') ??
      pickGuideMatch(preferred, needle, 'prefix') ??
      pickGuideMatch(nodes, needle, 'exact') ??
      pickGuideMatch(preferred, needle, 'includes') ??
      pickGuideMatch(nodes, needle, 'prefix') ??
      pickGuideMatch(nodes, needle, 'includes')
    )
  }
  return null
}

const waitForTarget = async (
  target: GuideSceneAction,
  runtime: GuideActionRuntime,
  timeout = 6000
): Promise<HTMLElement | null> => {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const found = findGuideTarget(target, queryRoot(runtime))
    if (found) {
      return found
    }
    await sleep(50)
  }
  return findGuideTarget(target, queryRoot(runtime))
}

const setNativeValue = (element: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value')
  descriptor?.set?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
}

const keyCodeFromKey = (key: string, code?: string): number => {
  if (code === 'Semicolon' || key === ';') {
    return 186
  }
  if (code === 'Quote' || key === "'") {
    return 222
  }
  if (key === 'Enter') {
    return 13
  }
  if (key === 'Backspace') {
    return 8
  }
  if (key === ' ') {
    return 32
  }
  if (key.length === 1) {
    return key.toUpperCase().charCodeAt(0)
  }
  return 0
}

const dispatchKey = (key: string, extras: KeyboardEventInit = {}, root?: ParentNode): void => {
  const eventInit: KeyboardEventInit = {
    key,
    bubbles: true,
    cancelable: true,
    ...extras,
  }
  const keyCode = keyCodeFromKey(key, extras.code)
  for (const type of ['keydown', 'keyup'] as const) {
    const event = new KeyboardEvent(type, eventInit)
    Object.defineProperty(event, 'keyCode', { get: () => keyCode })
    Object.defineProperty(event, 'which', { get: () => keyCode })
    if (root instanceof HTMLElement) {
      Object.defineProperty(event, '__guideRoot', { value: root })
      rememberGuidePreview(getGuidePreviewFromNode(root))
    }
    document.dispatchEvent(event)
  }
}

const clickTarget = (target: HTMLElement): void => {
  rememberGuidePreview(getGuidePreviewFromNode(target))
  const pointerInit: PointerEventInit = {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
  }
  try {
    target.dispatchEvent(new PointerEvent('pointerdown', pointerInit))
    target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    target.dispatchEvent(new PointerEvent('pointerup', pointerInit))
    target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }))
  } catch {
    // Synthetic pointer events can fail in embedded previews; the click still proceeds.
  }
  if (typeof target.click === 'function') {
    target.click()
  } else {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  releaseGuideFocus()
}

export const releaseGuideFocus = (root?: ParentNode): void => {
  const active = document.activeElement
  if (active instanceof HTMLElement && (!root || root === document || (root instanceof Node && root.contains(active)))) {
    active.blur()
  }
}

const fillValue = (
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
  runtime: GuideActionRuntime
): void => {
  rememberGuidePreview(getGuidePreviewFromNode(element))
  element.focus({ preventScroll: true })
  setNativeValue(element, value)
  releaseGuideFocus(runtime.root)
}

export const runGuideActions = async (
  actions: GuideSceneAction[] = [],
  runtime: GuideActionRuntime = {}
): Promise<void> => {
  for (const action of actions) {
    if (runtime.isCancelled?.()) {
      return
    }
    if (action.type === 'wait') {
      await sleep(action.ms ?? 200)
      continue
    }
    if (action.type === 'keys') {
      for (const key of action.value ?? '') {
        if (runtime.isCancelled?.()) {
          return
        }
        dispatchKey(key, {}, runtime.root)
        await sleep(30)
      }
      continue
    }
    if (action.type === 'hotkey') {
      dispatchKey(action.value ?? ';', { ctrlKey: true, code: 'Semicolon' }, runtime.root)
      await sleep(80)
      continue
    }
    let target = await waitForTarget(action, runtime)
    if (!target) {
      const expand = findGuideTarget({ n: 0, selector: 'button[aria-label="展开侧边栏"]' }, queryRoot(runtime))
      if (expand) {
        clickTarget(expand)
        await sleep(220)
      }
      target = await waitForTarget(action, runtime)
    }
    if (!target) {
      continue
    }
    if (action.type === 'click') {
      clickTarget(target)
      continue
    }
    if (action.type === 'fill' && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
      fillValue(target, action.value ?? '', runtime)
    }
  }
}
