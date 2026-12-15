import React, { useRef, useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import s from './index.module.less'
import { CheckIcon, MenuIcon, PlusIcon } from 'lucide-react'
import { useTranslate } from '@/services/i18n'

interface HoverPopoverProps {
  actionLabel: string
  onAction: () => void
  loading?: boolean
  done?: boolean
  block?: boolean
  viewLabel?: string
  onView?: () => void
}

export const HoverPopover: React.FC<React.PropsWithChildren<HoverPopoverProps>> = ({
  actionLabel,
  onAction,
  loading = false,
  done = false,
  block = false,
  viewLabel,
  onView,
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

  const wrapperProps = {
    className: block ? s.Block : s.Wrapper,
    onPointerEnter: show,
    onPointerLeave: hide,
    onFocus: show,
    onBlur: hide,
  }

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen} modal={false}>
      {block ? (
        <div {...wrapperProps}>
          <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
        </div>
      ) : (
        <span {...wrapperProps}>
          <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
        </span>
      )}
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={s.Content}
          side="top"
          align="center"
          sideOffset={8}
          onPointerEnter={show}
          onPointerLeave={hide}
          onFocus={show}
          onBlur={hide}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <DropdownMenu.Item
            className={s.MenuItem}
            onSelect={() => {
              if (loading || done) {
                return
              }
              onAction()
            }}
            {...(done && { 'data-success': '' })}
          >
            {done ? <CheckIcon /> : <PlusIcon />}
            {actionLabel}
          </DropdownMenu.Item>
          {done && onView && (
            <DropdownMenu.Item
              className={s.MenuItem}
              onSelect={() => {
                setOpen(false)
                onView()
              }}
            >
              <MenuIcon />
              {viewLabel ?? t('common.view')}
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
