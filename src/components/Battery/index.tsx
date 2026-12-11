import type React from 'react'
import { IoMdInfinite } from 'react-icons/io'
import NumberFlow from '@number-flow/react'
import clsx from 'classnames'
import s from './index.module.less'

interface BatteryIconProps {
  value: number
}

export const BatteryIcon: React.FC<BatteryIconProps> = ({ value }) => {
  const color = value < 20 ? '#ef4444' : '#22c55e'
  return (
    <svg
      stroke="currentColor"
      fill="currentColor"
      strokeWidth="0"
      viewBox="0 0 512 512"
      height="200px"
      width="200px"
      xmlns="http://www.w3.org/2000/svg"
      className={s.BatteryIcon}
    >
      <rect
        width="400"
        height="224"
        x="32"
        y="144"
        fill="none"
        strokeLinecap="square"
        strokeMiterlimit="10"
        strokeWidth="32"
        rx="45.7"
        ry="45.7"
      />
      <rect
        width={(20 + 272.63 * value) / 100}
        height="114.14"
        x="85.69"
        y="198.93"
        color={color}
        strokeLinecap="square"
        strokeMiterlimit="10"
        strokeWidth="32"
        rx="4"
        ry="4"
      />
      <path
        fill="none"
        strokeLinecap="round"
        strokeMiterlimit="10"
        strokeWidth="32"
        d="M480 218.67v74.66"
      />
    </svg>
  )
}

interface BatteryProps extends React.ComponentProps<'div'> {
  value: number
  size?: number | string
}

export const Battery: React.FC<BatteryProps> = ({
  value,
  size = '2rem',
  className,
  ...restProps
}) => {
  const safeValue = Math.max(0, Math.min(100, value))
  return (
    <div
      className={clsx(s.Battery, className)}
      style={{ '--size': size } as React.CSSProperties}
      {...restProps}
    >
      <BatteryIcon value={safeValue} />
      {value === Infinity ? (
        <IoMdInfinite className={s.BatteryInfinityIcon} />
      ) : (
        <NumberFlow className={s.BatteryValue} value={safeValue} animated={true} willChange />
      )}
    </div>
  )
}
