'use client'

import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export const useReflectiveCard = <T extends HTMLElement>(): RefObject<T | null> => {
  const ref = useRef<T>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }

    const x = { value: 0, velocity: 0, target: 0 }
    const y = { value: 0, velocity: 0, target: 0 }
    const light = { value: 0, target: 0 }
    let pointerX = 50
    let pointerY = 50
    let frameId = 0
    let last = 0

    const write = () => {
      element.style.setProperty('--tilt-x', `${(y.value * 4).toFixed(3)}deg`)
      element.style.setProperty('--tilt-y', `${(-x.value * 4).toFixed(3)}deg`)
      element.style.setProperty('--glare-x', `${pointerX.toFixed(2)}%`)
      element.style.setProperty('--glare-y', `${pointerY.toFixed(2)}%`)
      element.style.setProperty('--glare-opacity', light.value.toFixed(4))
    }

    const frame = (now: number) => {
      frameId = 0
      const delta = Math.min(0.05, (now - last) / 1000 || 0)
      last = now
      const steps = Math.max(1, Math.ceil(delta / (1 / 120)))
      const step = delta / steps

      for (let index = 0; index < steps; index += 1) {
        for (const axis of [x, y]) {
          axis.velocity += (140 * (axis.target - axis.value) - 14 * axis.velocity) * step
          axis.value += axis.velocity * step
        }
      }
      light.value += (light.target - light.value) * (1 - Math.exp(-delta / 0.35))

      const moving =
        Math.abs(x.target - x.value) > 0.0005 ||
        Math.abs(y.target - y.value) > 0.0005 ||
        Math.abs(x.velocity) > 0.0005 ||
        Math.abs(y.velocity) > 0.0005 ||
        Math.abs(light.target - light.value) > 0.002

      if (!moving) {
        x.value = x.target
        y.value = y.target
        x.velocity = 0
        y.velocity = 0
        light.value = light.target
      }

      write()
      if (moving) {
        frameId = requestAnimationFrame(frame)
      }
    }

    const wake = () => {
      if (frameId !== 0) {
        return
      }
      last = performance.now()
      frameId = requestAnimationFrame(frame)
    }

    const aim = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect()
      if (!rect.width || !rect.height) {
        return
      }
      const relativeX = (event.clientX - rect.left) / rect.width
      const relativeY = (event.clientY - rect.top) / rect.height
      x.target = clamp(relativeX * 2 - 1, -1, 1)
      y.target = clamp(relativeY * 2 - 1, -1, 1)
      pointerX = clamp(relativeX * 100, 0, 100)
      pointerY = clamp(relativeY * 100, 0, 100)
      light.target = 1
      wake()
    }

    const release = () => {
      x.target = 0
      y.target = 0
      light.target = 0
      wake()
    }

    element.addEventListener('pointerenter', aim)
    element.addEventListener('pointermove', aim)
    element.addEventListener('pointerleave', release)

    return () => {
      cancelAnimationFrame(frameId)
      element.removeEventListener('pointerenter', aim)
      element.removeEventListener('pointermove', aim)
      element.removeEventListener('pointerleave', release)
      element.style.removeProperty('--tilt-x')
      element.style.removeProperty('--tilt-y')
      element.style.removeProperty('--glare-x')
      element.style.removeProperty('--glare-y')
      element.style.removeProperty('--glare-opacity')
    }
  }, [])

  return ref
}
