'use client'

import type React from 'react'
import { Spinner } from '@dianwo.co/ui'
import s from './index.module.less'

interface GuideFrameProps {
  compact?: boolean
  loading?: boolean
}

const GuideFrame: React.FC<React.PropsWithChildren<GuideFrameProps>> = ({
  compact = false,
  loading = false,
  children,
}) => {
  return (
    <div className={compact ? s.Compact : s.Frame}>
      <div className={s.Chrome}>
        <span className={s.Light} data-color="red" />
        <span className={s.Light} data-color="yellow" />
        <span className={s.Light} data-color="green" />
      </div>
      <div className={s.Body}>
        {children}
        {loading ? (
          <div className={s.Loading}>
            <Spinner className={s.Spinner} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default GuideFrame
