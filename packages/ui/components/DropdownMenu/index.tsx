import type React from 'react'
import { DropdownMenu as RadixDropdownMenu } from 'radix-ui'
import { cx } from '../lib/cx'
import s from './index.module.less'

export type DropdownMenuProps = React.ComponentProps<typeof RadixDropdownMenu.Root>

export const DropdownMenu: React.FC<DropdownMenuProps> = (props) => (
  <RadixDropdownMenu.Root {...props} />
)

export type DropdownMenuTriggerProps = React.ComponentPropsWithoutRef<
  typeof RadixDropdownMenu.Trigger
>

export const DropdownMenuTrigger: React.FC<DropdownMenuTriggerProps> = (props) => (
  <RadixDropdownMenu.Trigger {...props} />
)

export type DropdownMenuContentProps = React.ComponentPropsWithoutRef<
  typeof RadixDropdownMenu.Content
>

export const DropdownMenuContent: React.FC<DropdownMenuContentProps> = ({
  className,
  align = 'end',
  sideOffset = 6,
  collisionPadding = 12,
  children,
  ...props
}) => (
  <RadixDropdownMenu.Portal>
    <RadixDropdownMenu.Content
      className={cx(s.Content, className)}
      align={align}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      {...props}
    >
      {children}
    </RadixDropdownMenu.Content>
  </RadixDropdownMenu.Portal>
)

export type DropdownMenuItemProps = React.ComponentPropsWithoutRef<
  typeof RadixDropdownMenu.Item
> & {
  variant?: 'default' | 'danger' | 'success'
}

export const DropdownMenuItem: React.FC<DropdownMenuItemProps> = ({
  className,
  variant = 'default',
  ...props
}) => (
  <RadixDropdownMenu.Item
    className={cx(
      s.Item,
      variant === 'danger' && s.ItemDanger,
      variant === 'success' && s.ItemSuccess,
      className
    )}
    {...props}
  />
)

export type DropdownMenuSeparatorProps = React.ComponentPropsWithoutRef<
  typeof RadixDropdownMenu.Separator
>

export const DropdownMenuSeparator: React.FC<DropdownMenuSeparatorProps> = ({
  className,
  ...props
}) => <RadixDropdownMenu.Separator className={cx(s.Separator, className)} {...props} />
