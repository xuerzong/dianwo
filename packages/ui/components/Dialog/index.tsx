import type React from 'react'
import { Dialog } from 'radix-ui'
import { cx } from '../lib/cx'
import s from './index.module.less'

export const DialogOverlay: React.FC<{ zIndex?: number }> = ({ zIndex }) => (
  <Dialog.Overlay className={s.Backdrop} style={zIndex === undefined ? undefined : { zIndex }} />
)

export type DialogContentProps = React.ComponentPropsWithoutRef<typeof Dialog.Content> & {
  zIndex?: number
}

export const DialogContent: React.FC<DialogContentProps> = ({
  className,
  children,
  zIndex,
  style,
  ...props
}) => (
  <Dialog.Content
    className={cx(s.Popup, className)}
    style={zIndex === undefined ? style : { ...style, zIndex }}
    {...props}
  >
    {children}
  </Dialog.Content>
)
