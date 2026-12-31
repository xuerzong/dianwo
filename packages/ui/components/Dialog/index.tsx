import type React from 'react'
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { Dialog as RadixDialog } from 'radix-ui'
import { X } from 'lucide-react'
import { Drawer } from 'vaul'
import { cx } from '../lib/cx'
import { useUiTranslate } from '../lib/i18n'
import { useDialogZIndex } from '../lib/z-index'
import { usePortalContainer } from '../lib/portal-container'
import s from './index.module.less'

const MOBILE_DIALOG_QUERY = '(max-width: 640px)'

const subscribeMobileDialog = (onChange: () => void): (() => void) => {
  const media = window.matchMedia(MOBILE_DIALOG_QUERY)
  media.addEventListener('change', onChange)
  return () => {
    media.removeEventListener('change', onChange)
  }
}

const getMobileDialogSnapshot = (): boolean => {
  if (document.querySelector('[data-guide-preview]')) {
    return false
  }
  return window.matchMedia(MOBILE_DIALOG_QUERY).matches
}

const getMobileDialogServerSnapshot = (): boolean => false

const useMobileDialog = (): boolean => {
  return useSyncExternalStore(
    subscribeMobileDialog,
    getMobileDialogSnapshot,
    getMobileDialogServerSnapshot
  )
}

type MobileDialogPresentation = 'sheet' | 'page' | 'center'

interface DialogOpenContextValue {
  open: boolean
  mobile: boolean
  mobilePresentation: MobileDialogPresentation
}

const DialogOpenContext = createContext<DialogOpenContextValue>({
  open: false,
  mobile: false,
  mobilePresentation: 'sheet',
})

export interface DialogProps extends Omit<React.ComponentProps<typeof RadixDialog.Root>, 'open'> {
  open: boolean
  mobilePresentation?: MobileDialogPresentation
}

export const Dialog: React.FC<React.PropsWithChildren<DialogProps>> = ({
  open,
  children,
  mobilePresentation = 'sheet',
  modal,
  ...props
}) => {
  const mobile = useMobileDialog()
  const portalContainer = usePortalContainer()
  const resolvedModal = portalContainer ? false : modal
  const contextValue = useMemo<DialogOpenContextValue>(() => {
    return { open, mobile, mobilePresentation }
  }, [mobile, mobilePresentation, open])
  const useSheet = mobile && mobilePresentation === 'sheet'

  return (
    <DialogOpenContext.Provider value={contextValue}>
      {useSheet ? (
        <Drawer.Root
          open={open}
          modal={resolvedModal}
          {...(props as React.ComponentProps<typeof Drawer.Root>)}
        >
          {children}
        </Drawer.Root>
      ) : (
        <RadixDialog.Root open={open} modal={resolvedModal} {...props}>
          {children}
        </RadixDialog.Root>
      )}
    </DialogOpenContext.Provider>
  )
}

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
  const { open, mobile, mobilePresentation } = useContext(DialogOpenContext)
  const zIndex = useDialogZIndex(open)
  const portalContainer = usePortalContainer()
  const contentRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open || portalContainer) {
      return
    }
    const content = contentRef.current
    if (!content) {
      return
    }
    const input = content.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not([type="color"]):not([disabled]), textarea:not([disabled]), [contenteditable="true"]'
    )
    if (input) {
      input.focus()
    }
  }, [open, portalContainer])

  const keepPreviewOpen = (event: Event) => {
    if (portalContainer) {
      event.preventDefault()
    }
  }

  const previewOverlay = (className: string) => {
    if (portalContainer) {
      return <div className={className} style={{ zIndex }} aria-hidden="true" />
    }
    return null
  }

  if (mobile && mobilePresentation === 'page') {
    return (
      <RadixDialog.Portal container={portalContainer}>
        {previewOverlay(s.PageOverlay) ?? <RadixDialog.Overlay className={s.PageOverlay} style={{ zIndex }} />}
        <RadixDialog.Content
          ref={contentRef}
          className={cx(s.PageContent, className)}
          style={{ ...style, zIndex: zIndex + 1 }}
          {...props}
          onPointerDownOutside={keepPreviewOpen}
          onFocusOutside={keepPreviewOpen}
          onInteractOutside={keepPreviewOpen}
        >
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    )
  }

  if (mobile && mobilePresentation === 'sheet') {
    return (
      <Drawer.Portal container={portalContainer}>
        {previewOverlay(s.DrawerOverlay) ?? <Drawer.Overlay className={s.DrawerOverlay} style={{ zIndex }} />}
        <Drawer.Content
          ref={contentRef}
          className={s.DrawerContent}
          style={{ zIndex: zIndex + 1 }}
          {...props}
        >
          <div className={s.DrawerHandle} aria-hidden="true" />
          <div className={cx(s.DrawerBody, className)} style={style}>
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    )
  }

  return (
    <RadixDialog.Portal container={portalContainer}>
      {previewOverlay(s.Overlay) ?? <RadixDialog.Overlay className={s.Overlay} style={{ zIndex }} />}
      <RadixDialog.Content
        ref={contentRef}
        className={cx(s.Content, SIZE_CLASS[size], className)}
        style={{ ...style, zIndex: zIndex + 1 }}
        {...props}
        onPointerDownOutside={keepPreviewOpen}
        onFocusOutside={keepPreviewOpen}
        onInteractOutside={keepPreviewOpen}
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
        {children ?? <X />}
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
