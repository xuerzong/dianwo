import React, { useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import s from './index.module.less'
import { FaCheck, FaPlus } from 'react-icons/fa6'

interface HoverPopoverProps {
  actionLabel: string
  onAction: () => void
  loading?: boolean
  done?: boolean
  block?: boolean
}

export const HoverPopover: React.FC<React.PropsWithChildren<HoverPopoverProps>> = ({
  actionLabel,
  onAction,
  loading = false,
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
    timer.current = window.setTimeout(() => setOpen(true), 120)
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
          <div
            className={s.SelectItem}
            onClick={(event) => {
              if (loading) return
              event.stopPropagation()
              onAction()
            }}
            {...(done && { 'data-success': '' })}
          >
            {done ? <FaCheck /> : <FaPlus />}
            {actionLabel}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
