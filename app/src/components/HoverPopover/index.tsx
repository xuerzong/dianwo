import React, { useRef, useState } from 'react'
import { CheckIcon, MenuIcon, PlusIcon } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@dianwo/ui'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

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
        onPointerEnter={show}
        onPointerLeave={hide}
        onFocus={show}
        onBlur={hide}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DropdownMenuItem
          variant={done ? 'success' : 'default'}
          onSelect={() => {
            if (loading || done) {
              return
            }
            onAction()
          }}
        >
          {done ? <CheckIcon /> : <PlusIcon />}
          {actionLabel}
        </DropdownMenuItem>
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
