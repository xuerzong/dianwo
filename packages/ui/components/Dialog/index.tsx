import type React from 'react'
import { createContext, useContext } from 'react'
import { Dialog as RadixDialog } from 'radix-ui'
import { X } from 'lucide-react'
import { cx } from '../lib/cx'
import { useUiTranslate } from '../lib/i18n'
import { useDialogZIndex } from '../lib/z-index'
import s from './index.module.less'

const DialogOpenContext = createContext(false)

export interface DialogProps extends Omit<React.ComponentProps<typeof RadixDialog.Root>, 'open'> {
  open: boolean
}

export const Dialog: React.FC<React.PropsWithChildren<DialogProps>> = ({
  open,
  children,
  ...props
}) => (
  <DialogOpenContext.Provider value={open}>
    <RadixDialog.Root open={open} {...props}>
      {children}
    </RadixDialog.Root>
  </DialogOpenContext.Provider>
)

type DialogSize = 'sm' | 'md' | 'lg' | 'xl'

const SIZE_CLASS: Record<DialogSize, string> = {
  sm: s.Sm,
  md: s.Md,
  lg: s.Lg,
  xl: s.Xl,
}

export type DialogContentProps = React.ComponentPropsWithoutRef<typeof RadixDialog.Content> & {
  size?: DialogSize
}

export const DialogContent: React.FC<DialogContentProps> = ({
  className,
  children,
  style,
  size = 'md',
  ...props
}) => {
  const open = useContext(DialogOpenContext)
  const zIndex = useDialogZIndex(open)

  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className={s.Overlay} style={{ zIndex }} />
      <RadixDialog.Content
        className={cx(s.Content, SIZE_CLASS[size], className)}
        style={{ ...style, zIndex: zIndex + 1 }}
        {...props}
      >
        {children}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  )
}

export type DialogHeaderProps = React.HTMLAttributes<HTMLDivElement>

export const DialogHeader: React.FC<DialogHeaderProps> = ({ className, ...props }) => (
  <div className={cx(s.Header, className)} {...props} />
)

export type DialogTitleProps = React.ComponentPropsWithoutRef<typeof RadixDialog.Title>

export const DialogTitle: React.FC<DialogTitleProps> = ({ className, ...props }) => (
  <RadixDialog.Title className={cx(s.Title, className)} {...props} />
)

export type DialogDescriptionProps = React.ComponentPropsWithoutRef<typeof RadixDialog.Description>

export const DialogDescription: React.FC<DialogDescriptionProps> = ({ className, ...props }) => (
  <RadixDialog.Description className={cx(s.Description, className)} {...props} />
)

export type DialogCloseProps = React.ComponentPropsWithoutRef<'button'>

export const DialogClose: React.FC<DialogCloseProps> = ({ className, children, ...props }) => {
  const t = useUiTranslate()

  return (
    <RadixDialog.Close asChild>
      <button
        type="button"
        aria-label={t('common.close')}
        className={cx(s.Close, className)}
        {...props}
      >
        {children ?? <X size={16} />}
      </button>
    </RadixDialog.Close>
  )
}

type DialogFooterAlign = 'start' | 'center' | 'end'

export type DialogFooterProps = React.HTMLAttributes<HTMLDivElement> & {
  align?: DialogFooterAlign
}

export const DialogFooter: React.FC<DialogFooterProps> = ({
  className,
  align = 'end',
  ...props
}) => (
  <div
    className={cx(
      s.Footer,
      align === 'start' && s.FooterStart,
      align === 'center' && s.FooterCenter,
      className
    )}
    {...props}
  />
)
