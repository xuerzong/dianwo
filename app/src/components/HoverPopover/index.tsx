import React, { useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { Button } from '@/components/base/Button'
import s from './index.module.less'

interface HoverPopoverProps {
  actionLabel: string
  onAction: () => void
  busy?: boolean
  done?: boolean
  block?: boolean
}

export const HoverPopover: React.FC<React.PropsWithChildren<HoverPopoverProps>> = ({
  actionLabel,
  onAction,
  busy = false,
  done = false,
  block = false,
  children,
}) => {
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
    timer.current = window.setTimeout(() => setOpen(true), 220)
  }

  const hide = () => {
    clearTimer()
    timer.current = window.setTimeout(() => setOpen(false), 120)
  }

  const wrapperProps = {
    className: block ? s.Block : s.Wrapper,
    onPointerEnter: show,
    onPointerLeave: hide,
    onFocus: show,
    onBlur: hide,
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      {block ? (
        <div {...wrapperProps}>
          <Popover.Trigger asChild>{children}</Popover.Trigger>
        </div>
      ) : (
        <span {...wrapperProps}>
          <Popover.Trigger asChild>{children}</Popover.Trigger>
        </span>
      )}
      <Popover.Portal>
        <Popover.Content
          className={s.Content}
          side="top"
          align="center"
          sideOffset={8}
          onPointerEnter={show}
          onPointerLeave={hide}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <Button
            variant="primary"
            size="sm"
            loading={busy}
            disabled={done}
            onClick={(event) => {
              event.stopPropagation()
              onAction()
            }}
          >
            {actionLabel}
          </Button>
          <Popover.Arrow className={s.Arrow} width={10} height={5} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
