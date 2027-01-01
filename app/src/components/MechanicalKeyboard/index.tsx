import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import clsx from 'classnames'
import {
  ACTIVITY_STATE,
  CAPS_LOCK_STATE,
  CASE,
  CASE_HEIGHT,
  CASE_TOP_HEIGHT,
  CASE_WIDTH,
  INNER_HEIGHT,
  INNER_WIDTH,
  PLACED_KEYS,
  SHIFT_CODES,
  THEMES,
  VIEWBOX_PADDING,
  WENSITY_SOUND_URL,
  VOLUME_STEPS,
  clamp,
  getKeyValue,
  luminance,
  shade,
  type KeyboardTheme,
  type KeyboardThemeName,
  type SwitchType,
} from './constants'
import {
  MechanicalKeyboardContext,
  createKeyStore,
  useKeyState,
  useMechanicalKeyboard,
  type KeySource,
  type MechanicalKeyboardContextValue,
} from './context'
import { Keycap, KeyShadow } from './Keycap'
import { Knob } from './Knob'
import { useKeyboardSound } from './useKeyboardSound'
import s from './index.module.less'

const isEditableTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  )
}

export interface MechanicalKeyboardKeyEvent {
  code: string
  phase: 'down' | 'up'
  source: KeySource
}

export interface MechanicalKeyboardProps {
  className?: string
  theme?: KeyboardThemeName | KeyboardTheme
  switchType?: SwitchType
  volume?: number
  onVolumeChange?: (volume: number) => void
  enableSound?: boolean
  enableHaptics?: boolean
  soundUrl?: string
  physicalKeysEnabled?: boolean
  disabled?: boolean
  emitKeyEvents?: boolean
  showVisual?: boolean
  onKeyEvent?: (event: MechanicalKeyboardKeyEvent) => void
}

const KeyboardLeds: React.FC = () => {
  const { theme, store } = useMechanicalKeyboard()
  const capsLock = useKeyState(store, CAPS_LOCK_STATE)
  const activity = useKeyState(store, ACTIVITY_STATE)
  const y = CASE.frame / 2
  const right = CASE_WIDTH - CASE.frame - 6

  return (
    <g aria-hidden>
      {[
        { on: capsLock, x: right - 12 },
        { on: activity, x: right },
      ].map(({ on, x }) => (
        <g key={x}>
          <circle cx={x} cy={y} fill={`rgba(${theme.case.shadowRgb}, 0.22)`} r={1.9} />
          <circle cx={x} cy={y - 0.4} fill="rgba(255,255,255,0.5)" r={0.8} />
          <circle
            cx={x}
            cy={y}
            fill={theme.case.led}
            r={1.9}
            style={{
              filter: `drop-shadow(0 0 2.5px ${theme.case.led})`,
              opacity: on ? 1 : 0,
              transition: on ? 'none' : 'opacity 240ms ease-out',
            }}
          />
        </g>
      ))}
    </g>
  )
}

const KeycapDefs: React.FC = () => {
  const { ids, theme } = useMechanicalKeyboard()

  return (
    <>
      <linearGradient id={`${ids}-walls`} x1="0" x2="1" y1="0" y2="0">
        <stop offset={0} stopColor="#fff" stopOpacity={0.1} />
        <stop offset={0.16} stopColor="#fff" stopOpacity={0} />
        <stop offset={0.84} stopColor="#000" stopOpacity={0} />
        <stop offset={1} stopColor="#000" stopOpacity={0.1} />
      </linearGradient>

      {(Object.keys(theme.variants) as Array<keyof typeof theme.variants>).map((name) => {
        const { bg } = theme.variants[name]
        const lightKeycap = luminance(bg) > 0.6

        return (
          <React.Fragment key={name}>
            <linearGradient id={`${ids}-skirt-${name}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset={0.55} stopColor={shade(bg, lightKeycap ? -0.12 : -0.2)} />
              <stop offset={1} stopColor={shade(bg, lightKeycap ? -0.24 : -0.36)} />
            </linearGradient>
            <linearGradient id={`${ids}-face-${name}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset={0} stopColor={shade(bg, lightKeycap ? 0.25 : 0.05)} />
              <stop offset={1} stopColor={shade(bg, lightKeycap ? -0.025 : -0.05)} />
            </linearGradient>
            <linearGradient id={`${ids}-rim-${name}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset={0} stopColor="#fff" stopOpacity={lightKeycap ? 0.9 : 0.22} />
              <stop offset={0.45} stopColor="#fff" stopOpacity={0} />
            </linearGradient>
          </React.Fragment>
        )
      })}

      <radialGradient cx={0.32} cy={0.12} id={`${ids}-sheen-cap`} r={0.85}>
        <stop offset={0} stopColor="#fff" stopOpacity={0.16} />
        <stop offset={1} stopColor="#fff" stopOpacity={0} />
      </radialGradient>
    </>
  )
}

const KeyboardCase: React.FC = () => {
  const { ids, theme } = useMechanicalKeyboard()
  const darkCase = luminance(theme.case.bottom) < 0.4
  const plate = {
    x: CASE.frame,
    y: CASE.frame,
    w: INNER_WIDTH,
    h: INNER_HEIGHT,
  }

  return (
    <>
      <defs>
        <filter height="200%" id={`${ids}-desk`} width="140%" x="-20%" y="-50%">
          <feGaussianBlur stdDeviation={14} />
        </filter>
        <filter height="140%" id={`${ids}-ao`} width="140%" x="-20%" y="-20%">
          <feGaussianBlur stdDeviation={2.2} />
        </filter>
        <filter height="160%" id={`${ids}-soft`} width="160%" x="-30%" y="-30%">
          <feGaussianBlur stdDeviation={1.1} />
        </filter>

        <linearGradient id={`${ids}-top`} x1="0" x2="0" y1="0" y2="1">
          <stop offset={0} stopColor={theme.case.top} />
          <stop offset={1} stopColor={theme.case.bottom} />
        </linearGradient>
        <linearGradient id={`${ids}-lip`} x1="0" x2="0" y1="0" y2="1">
          <stop offset={0} stopColor={theme.case.frontTop} />
          <stop offset={1} stopColor={theme.case.frontBottom} />
        </linearGradient>
        <linearGradient id={`${ids}-sheen`} x1="0" x2="1" y1="0" y2="0.6">
          <stop offset={0} stopColor="#fff" stopOpacity={darkCase ? 0.07 : 0.55} />
          <stop offset={0.4} stopColor="#fff" stopOpacity={0} />
          <stop offset={0.7} stopColor="#fff" stopOpacity={darkCase ? 0.03 : 0.2} />
          <stop offset={1} stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <linearGradient id={`${ids}-edge`} x1="0" x2="0" y1="0" y2="1">
          <stop offset={0} stopColor={theme.case.chamfer} />
          <stop offset={0.08} stopColor={theme.case.chamfer} stopOpacity={0} />
        </linearGradient>
        <linearGradient id={`${ids}-well-shade`} x1="0" x2="0" y1="0" y2="1">
          <stop offset={0} stopColor="#000" stopOpacity={darkCase ? 0.55 : 0.14} />
          <stop offset={0.05} stopColor="#000" stopOpacity={0} />
        </linearGradient>

        <KeycapDefs />
      </defs>

      <rect
        fill={`rgba(${theme.case.shadowRgb}, ${darkCase ? 0.8 : 0.42})`}
        filter={`url(#${ids}-desk)`}
        height={CASE_HEIGHT - 30}
        rx={CASE.radius}
        width={CASE_WIDTH - 50}
        x={25}
        y={30}
      />
      <rect
        fill={`url(#${ids}-lip)`}
        height={CASE_HEIGHT}
        rx={CASE.radius}
        width={CASE_WIDTH}
        x={0}
        y={0}
      />
      <rect
        fill={`url(#${ids}-top)`}
        height={CASE_TOP_HEIGHT}
        rx={CASE.radius}
        width={CASE_WIDTH}
        x={0}
        y={0}
      />
      <rect
        fill={`url(#${ids}-sheen)`}
        height={CASE_TOP_HEIGHT}
        rx={CASE.radius}
        width={CASE_WIDTH}
        x={0}
        y={0}
      />
      <rect
        fill="none"
        height={CASE_TOP_HEIGHT - 1}
        rx={CASE.radius - 0.5}
        stroke={`url(#${ids}-edge)`}
        strokeWidth={1}
        width={CASE_WIDTH - 1}
        x={0.5}
        y={0.5}
      />
      <rect
        fill={shade(theme.case.plate, darkCase ? -0.2 : 0)}
        height={plate.h}
        rx={6}
        width={plate.w}
        x={plate.x}
        y={plate.y}
      />
      <rect
        fill={`url(#${ids}-well-shade)`}
        height={plate.h}
        rx={6}
        width={plate.w}
        x={plate.x}
        y={plate.y}
      />
      <rect
        fill="none"
        height={plate.h + 1.4}
        rx={6.7}
        stroke={theme.case.chamfer}
        strokeOpacity={darkCase ? 0.35 : 0.85}
        strokeWidth={0.8}
        width={plate.w + 1.4}
        x={plate.x - 0.7}
        y={plate.y - 0.7}
      />

      <KeyboardLeds />

      <g filter={`url(#${ids}-ao)`}>
        {PLACED_KEYS.map((placed) => (
          <KeyShadow key={placed.spec.code} placed={placed} />
        ))}
      </g>

      {PLACED_KEYS.map((placed) => (
        <Keycap key={placed.spec.code} placed={placed} />
      ))}
    </>
  )
}

export const MechanicalKeyboard: React.FC<MechanicalKeyboardProps> = ({
  className,
  theme = 'ocean',
  switchType = 'linear',
  volume = 0.5,
  onVolumeChange,
  enableSound = true,
  enableHaptics = true,
  soundUrl = WENSITY_SOUND_URL,
  physicalKeysEnabled = true,
  disabled = false,
  emitKeyEvents = false,
  showVisual = true,
  onKeyEvent,
}) => {
  const [store] = useState(createKeyStore)
  const [internalVolume, setInternalVolume] = useState(() => clamp(volume))
  const reactId = useId()
  const ids = useMemo(() => `mk${reactId.replace(/[^a-zA-Z0-9]/g, '')}`, [reactId])
  const themeConfig = typeof theme === 'string' ? (THEMES[theme] ?? THEMES.ocean) : theme
  const pressedSourcesRef = useRef(new Map<string, KeySource>())
  const volumeRef = useRef(clamp(volume))
  const onVolumeChangeRef = useRef(onVolumeChange)
  const onKeyEventRef = useRef(onKeyEvent)
  const disabledRef = useRef(disabled)
  const hapticsRef = useRef(enableHaptics)
  const activityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  onVolumeChangeRef.current = onVolumeChange
  onKeyEventRef.current = onKeyEvent
  disabledRef.current = disabled
  hapticsRef.current = enableHaptics

  const { playKey, playDetent } = useKeyboardSound({
    enableSound,
    soundUrl,
    switchType,
    volume: internalVolume,
  })

  useEffect(() => {
    const next = clamp(volume)
    volumeRef.current = next
    setInternalVolume(next)
  }, [volume])

  const clearActive = useCallback(
    (notify = false) => {
      for (const [code, source] of [...pressedSourcesRef.current]) {
        pressedSourcesRef.current.delete(code)
        store.set(code, false)

        if (notify) {
          onKeyEventRef.current?.({ code, phase: 'up', source })
        }
      }

      store.set(ACTIVITY_STATE, false)
    },
    [store]
  )

  const dispatchSyntheticKeyEvent = useCallback(
    (code: string, phase: 'down' | 'up') => {
      if (!emitKeyEvents) {
        return
      }

      const key = getKeyValue(code)
      if (!key) {
        return
      }

      document.dispatchEvent(
        new KeyboardEvent(phase === 'down' ? 'keydown' : 'keyup', {
          key,
          code,
          bubbles: true,
          cancelable: true,
        })
      )
    },
    [emitKeyEvents]
  )

  const press = useCallback(
    (code: string, source: KeySource) => {
      if (disabledRef.current) {
        return
      }
      if (pressedSourcesRef.current.has(code)) {
        return
      }

      pressedSourcesRef.current.set(code, source)
      store.set(code, true)
      store.set(ACTIVITY_STATE, true)

      if (activityTimerRef.current) {
        clearTimeout(activityTimerRef.current)
      }

      activityTimerRef.current = setTimeout(() => {
        store.set(ACTIVITY_STATE, false)
      }, 90)

      if (code === 'CapsLock' && source === 'pointer') {
        store.set(CAPS_LOCK_STATE, !store.get(CAPS_LOCK_STATE))
      }

      if (source === 'pointer' && hapticsRef.current) {
        navigator.vibrate?.(12)
      }

      playKey(code, 'down')
      onKeyEventRef.current?.({ code, phase: 'down', source })

      if (source === 'pointer') {
        dispatchSyntheticKeyEvent(code, 'down')
      }
    },
    [dispatchSyntheticKeyEvent, playKey, store]
  )

  const release = useCallback(
    (code: string, source: KeySource) => {
      if (pressedSourcesRef.current.get(code) !== source) {
        return
      }

      pressedSourcesRef.current.delete(code)
      store.set(code, false)
      playKey(code, 'up')
      onKeyEventRef.current?.({ code, phase: 'up', source })

      if (source === 'pointer') {
        dispatchSyntheticKeyEvent(code, 'up')
      }
    },
    [dispatchSyntheticKeyEvent, playKey, store]
  )

  useEffect(() => {
    if (disabled) {
      clearActive()
    }
  }, [clearActive, disabled])

  useEffect(() => {
    if (disabled || !physicalKeysEnabled) {
      return
    }

    const updateCapsLock = (event: KeyboardEvent) => {
      if (typeof event.getModifierState === 'function') {
        store.set(CAPS_LOCK_STATE, event.getModifierState('CapsLock'))
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.body.dataset.modalOpen === 'true') {
        return
      }
      if (!event.isTrusted || event.isComposing || event.repeat) {
        return
      }
      if (isEditableTarget(event.target)) {
        return
      }

      updateCapsLock(event)
      press(event.code, 'physical')
    }

    const handleKeyUp = (event: KeyboardEvent) => {
      if (!event.isTrusted || event.isComposing) {
        return
      }

      updateCapsLock(event)
      release(event.code, 'physical')

      if (
        SHIFT_CODES.has(event.code) &&
        ![...pressedSourcesRef.current.keys()].some((code) => SHIFT_CODES.has(code))
      ) {
        for (const [code, source] of [...pressedSourcesRef.current]) {
          if (source === 'physical') {
            release(code, 'physical')
          }
        }
      }
    }

    const handleBlur = () => {
      clearActive(true)
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        clearActive(true)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [clearActive, disabled, physicalKeysEnabled, press, release, store])

  useEffect(() => {
    return () => {
      if (activityTimerRef.current) {
        clearTimeout(activityTimerRef.current)
      }
    }
  }, [])

  const handleVolumeChange = useCallback(
    (nextVolume: number) => {
      const next = Math.round(clamp(nextVolume) * 100) / 100
      const previous = volumeRef.current
      if (next === previous) {
        return
      }

      const stepOf = (value: number) => Math.floor(value * VOLUME_STEPS + 1e-6)
      volumeRef.current = next
      setInternalVolume(next)

      if (stepOf(next) !== stepOf(previous)) {
        playDetent(next)
      }

      onVolumeChangeRef.current?.(next)
    },
    [playDetent]
  )

  const contextValue = useMemo<MechanicalKeyboardContextValue>(
    () => ({
      ids,
      theme: themeConfig,
      store,
      press,
      release,
      disabled,
    }),
    [disabled, ids, press, release, store, themeConfig]
  )

  if (!showVisual) {
    return null
  }

  return (
    <MechanicalKeyboardContext.Provider value={contextValue}>
      <svg
        aria-label={`Mechanical keyboard, ${themeConfig.label} colorway`}
        className={clsx(s.Keyboard, disabled && s.Disabled, className)}
        role="group"
        viewBox={`${-VIEWBOX_PADDING.x} ${-VIEWBOX_PADDING.top} ${
          CASE_WIDTH + VIEWBOX_PADDING.x * 2
        } ${CASE_HEIGHT + VIEWBOX_PADDING.top + VIEWBOX_PADDING.bottom}`}
      >
        <KeyboardCase />
        <Knob disabled={disabled} onChange={handleVolumeChange} value={internalVolume} />
      </svg>
    </MechanicalKeyboardContext.Provider>
  )
}
