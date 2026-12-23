import type React from 'react'
import { Logo } from '@/components/Logo'
import { MobileLogin } from '@/components/MobileLogin'
import { RemoteServerConfig } from '@/components/RemoteServerConfig'
import { useIsMobileViewport } from '@/hooks/useIsMobileViewport'
import { cx } from '@/utils'
import s from './index.module.less'

export const LoginScreen: React.FC = () => {
  const isMobileViewport = useIsMobileViewport()

  return (
    <div className={cx(s.Screen, isMobileViewport && s.ScreenFlat)}>
      <div className={isMobileViewport ? s.Flat : s.Card}>
        <div className={s.Header}>
          <Logo />
        </div>
        <MobileLogin />
        <RemoteServerConfig />
      </div>
    </div>
  )
}
