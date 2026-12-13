import type React from 'react'
import { Tooltip as RadixTooltip } from 'radix-ui'
import s from './index.module.less'

export const TooltipProvider = RadixTooltip.Provider

interface TooltipProps {
  content: React.ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
  sideOffset?: number
  children: React.ReactNode
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  side = 'right',
  sideOffset = 8,
  children,
}) => (
  <RadixTooltip.Root>
    <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
    <RadixTooltip.Portal>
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
