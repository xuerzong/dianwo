import { useEffect, useMemo, useRef } from 'react'
import NumberFlow from '@number-flow/react'
import { XIcon } from 'lucide-react'
import { usePrevious } from 'ahooks'
import { Portal } from 'radix-ui'
import { translate } from '@/services/i18n'
import s from './index.module.less'

interface ComboProps {
  value: number
}

export const Combo: React.FC<ComboProps> = ({ value }) => {
  const preValue = usePrevious(value)
  const comboRef = useRef<HTMLDivElement>(null)
  const comboRootRef = useRef<HTMLDivElement>(null)
  const comboBackdropRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (typeof preValue === 'number' && value > preValue && value >= 2) {
      comboRootRef.current?.classList.add(s.ComboRootAnimation)
      comboRef.current?.classList.add(s.ComboAnimation)
      comboBackdropRef.current?.classList.add(s.ComboBackdropAnimation)
    }
  }, [value, preValue])

  const color = useMemo(() => {
    if (value <= 4) {
      return 'rgb(var(--color-orange-300))'
    }
    if (value <= 8) {
      return 'rgb(var(--color-orange-400))'
    }
    if (value <= 12) {
      return 'rgb(var(--color-orange-500))'
    }
    return 'rgb(var(--color-amber-600))'
  }, [value])

  return (
    <>
      <div
        ref={comboRootRef}
        className={s.ComboRoot}
        onAnimationEnd={() => {
          comboRootRef.current?.classList.remove(s.ComboRootAnimation)
        }}
      >
        <div
          ref={comboRef}
          className={s.Combo}
          style={{
            transform: `scale(${1 + value * 0.01})`,
            color,
          }}
          onAnimationEnd={() => {
            comboRef.current?.classList.remove(s.ComboAnimation)
          }}
        >
          {translate('practice.comboLabel')}
          <XIcon />
          <NumberFlow value={value} animated={true} willChange />
        </div>
      </div>

      <Portal.Root id="combo">
        <div
          ref={comboBackdropRef}
          style={{ color }}
          className={s.CombowBackdrop}
          onAnimationEnd={() => {
            comboBackdropRef.current?.classList.remove(s.ComboBackdropAnimation)
          }}
        />
      </Portal.Root>
    </>
  )
}
