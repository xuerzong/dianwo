import { colors, themeColors } from '@dianwo.co/constants'
import type React from 'react'
import { useId } from 'react'
import s from './index.module.less'

export const BRAND_MARK_PATH =
  'M49.912 165V74.12H74.488C83.448 74.12 91 75.8693 97.144 79.368C103.373 82.8667 108.109 88.0293 111.352 94.856C114.595 101.597 116.216 109.832 116.216 119.56C116.216 129.288 114.595 137.523 111.352 144.264C108.109 151.005 103.373 156.168 97.144 159.752C91 163.251 83.448 165 74.488 165H49.912ZM72.952 144.776H75.256C81.0587 144.776 85.4107 142.685 88.312 138.504C91.2133 134.323 92.664 128.008 92.664 119.56C92.664 111.112 91.2133 104.797 88.312 100.616C85.4107 96.4347 81.0587 94.344 75.256 94.344H72.952V144.776ZM127.43 184.2V165H188.87V184.2H127.43Z'

interface BrandMarkProps {
  className?: string
}

const BrandMark: React.FC<BrandMarkProps> = ({ className }) => {
  const gradientId = `brand-mark-${useId().replace(/:/g, '')}`

  return (
    <svg
      className={className ? `${s.Mark} ${className}` : s.Mark}
      viewBox="0 0 240 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="240" height="240" rx="48" fill={`url(#${gradientId})`} />
      <path d={BRAND_MARK_PATH} fill={themeColors.white} />
      <defs>
        <linearGradient
          id={gradientId}
          x1="120"
          y1="0"
          x2="120"
          y2="240"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={colors.blue[500]} />
          <stop offset="0.5" stopColor={colors.blue[700]} />
          <stop offset="1" stopColor={colors.blue[900]} />
        </linearGradient>
      </defs>
    </svg>
  )
}

export default BrandMark
