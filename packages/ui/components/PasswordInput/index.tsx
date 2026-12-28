import { useState } from 'react'
import type React from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '../Input'
import type { InputProps } from '../Input'
import { useUiTranslate } from '../lib/i18n'
import { cx } from '../lib/cx'
import s from './index.module.less'

export type PasswordInputProps = InputProps

export const PasswordInput: React.FC<PasswordInputProps> = ({
  className,
  disabled,
  size,
  ...props
}) => {
  const t = useUiTranslate()
  const [visible, setVisible] = useState(false)

  return (
    <div className={cx(s.Root, className)} data-size={size}>
      <Input
        {...props}
        size={size}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={s.Input}
      />
      <button
        type="button"
        className={s.Toggle}
        disabled={disabled}
        aria-label={visible ? t('common.hidePassword') : t('common.showPassword')}
        aria-pressed={visible}
        onClick={() => setVisible((previous) => !previous)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </button>
    </div>
  )
}

PasswordInput.displayName = 'PasswordInput'
