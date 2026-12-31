import type React from 'react'
import { Tooltip as RadixTooltip } from 'radix-ui'
import { usePortalContainer } from '../lib/portal-container'
import s from './index.module.less'

export const TooltipProvider = RadixTooltip.Provider

interface TooltipProps {
  content: React.ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
  sideOffset?: number
}

export const Tooltip: React.FC<React.PropsWithChildren<TooltipProps>> = ({
  content,
  side = 'right',
  sideOffset = 8,
  children,
}) => {
  const portalContainer = usePortalContainer()
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal container={portalContainer}>
        <RadixTooltip.Content
          className={s.Content}
          side={side}
          sideOffset={sideOffset}
          collisionPadding={8}
        >
          {content}
          <RadixTooltip.Arrow className={s.Arrow} width={10} height={5} />
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  )
}
