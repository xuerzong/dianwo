import React, { useRef, useState } from 'react'
import { CheckIcon, MenuIcon, PlusIcon } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Spinner,
} from '@dianwo.co/ui'
import { PlayIcon } from '@/components/PlayIcon'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface HoverPopoverProps {
  actionLabel?: string
  onAction?: () => void
  loading?: boolean
  done?: boolean
  block?: boolean
  viewLabel?: string
  onView?: () => void
  onPlay?: () => void
  playDisabled?: boolean
  playLoading?: boolean
  playPlaying?: boolean
}

export const HoverPopover: React.FC<React.PropsWithChildren<HoverPopoverProps>> = ({
  actionLabel,
  onAction,
  loading = false,
  done = false,
  block = false,
  viewLabel,
  onView,
  onPlay,
  playDisabled = false,
  playLoading = false,
  playPlaying = false,
  children,
}) => {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const timer = useRef<number | null>(null)

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  const show = () => {
    clearTimer()
    timer.current = window.setTimeout(() => setOpen(true), 120)
  }

  const hide = () => {
    clearTimer()
    timer.current = window.setTimeout(() => setOpen(false), 120)
  }

  const showFromMouse = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse') {
      show()
    }
  }

  const hideFromMouse = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse') {
      hide()
    }
  }

  const wrapperProps = {
    className: block ? s.Block : s.Wrapper,
    onPointerEnter: showFromMouse,
    onPointerLeave: hideFromMouse,
    onFocus: show,
    onBlur: hide,
  }

  const playItemDisabled = playDisabled || playLoading

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      {block ? (
        <div {...wrapperProps}>
          <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        </div>
      ) : (
        <span {...wrapperProps}>
          <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        </span>
      )}
      <DropdownMenuContent
        side="top"
        align="center"
        sideOffset={8}
        onPointerEnter={showFromMouse}
        onPointerLeave={hideFromMouse}
        onFocus={show}
        onBlur={hide}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {onPlay && (
          <DropdownMenuItem
            className={cx(
              playLoading ? s.LoadingItem : playDisabled && s.DisabledItem
            )}
            disabled={playItemDisabled}
            onSelect={(event) => {
              event.preventDefault()
              if (playItemDisabled) {
                return
              }
              onPlay()
            }}
          >
            <PlayIcon loading={playLoading} playing={playPlaying} />
            {t('common.playAudio')}
          </DropdownMenuItem>
        )}
        {actionLabel && onAction && (
          <DropdownMenuItem
            variant={done ? 'success' : 'default'}
            onSelect={() => {
              if (loading || done) {
                return
              }
              onAction()
            }}
          >
            {loading ? <Spinner className={s.Spin} /> : done ? <CheckIcon /> : <PlusIcon />}
            {actionLabel}
          </DropdownMenuItem>
        )}
        {done && onView && (
          <DropdownMenuItem
            onSelect={() => {
              setOpen(false)
              onView()
            }}
          >
            <MenuIcon />
            {viewLabel ?? t('common.view')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
