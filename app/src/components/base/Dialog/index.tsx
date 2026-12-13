import type React from 'react'
import { Dialog } from 'radix-ui'
import { cx } from '@/utils'
import s from './index.module.less'

export const DialogOverlay: React.FC = () => <Dialog.Overlay className={s.Backdrop} />

export type DialogContentProps = React.ComponentPropsWithoutRef<typeof Dialog.Content>

export const DialogContent: React.FC<DialogContentProps> = ({
  className,
  children,
  ...props
}) => (
  <Dialog.Content className={cx(s.Popup, className)} {...props}>
    {children}
  </Dialog.Content>
)
