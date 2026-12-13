import type React from 'react'
import { useState } from 'react'
import { Command } from 'cmdk'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useDialogZIndex } from '@/hooks/useDialogZIndex'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

export interface CommandSelectOption {
  value: string
  label: React.ReactNode
}

interface CommandSelectProps {
  value: string
  onValueChange: (value: string) => void
  options: CommandSelectOption[]
  placeholder?: string
  className?: string
  id?: string
  ariaLabel?: string
  disabled?: boolean
}

export const CommandSelect: React.FC<CommandSelectProps> = ({
  value,
  onValueChange,
  options,
  placeholder,
  className,
  id,
  ariaLabel,
  disabled = false,
}) => {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const zIndex = useDialogZIndex(open)
  const selected = options.find((option) => option.value === value)

  return (
    <>
      <button
        type="button"
        id={id}
        className={cx(s.Trigger, className)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen(true)}
      >
        <span className={cx(s.Value, !selected && s.Placeholder)}>
          {selected?.label ?? placeholder ?? ''}
        </span>
        <ChevronDown size={16} className={s.Icon} />
      </button>

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className={s.Overlay} style={{ zIndex }} />
          <Dialog.Content
            className={s.Dialog}
            style={{ zIndex: zIndex + 1 }}
            aria-describedby={undefined}
          >
            <Dialog.Title className="sr-only">
              {ariaLabel ?? placeholder ?? t('common.select')}
            </Dialog.Title>
            <Command className={s.Command} label={ariaLabel ?? t('common.select')}>
              <div className={s.SearchRow}>
                <Search size={16} className={s.SearchIcon} />
                <Command.Input className={s.Input} placeholder={t('common.search')} autoFocus />
              </div>
              <Command.List className={s.List}>
                <Command.Empty className={s.Empty}>{t('common.noResults')}</Command.Empty>
                {options.map((option) => (
                  <Command.Item
                    key={option.value}
                    className={s.Item}
                    onSelect={() => {
                      onValueChange(option.value)
                      setOpen(false)
                    }}
                  >
                    <span className={s.ItemMain}>{option.label}</span>
                    {option.value === value && <Check size={16} className={s.Check} />}
                  </Command.Item>
                ))}
              </Command.List>
            </Command>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
