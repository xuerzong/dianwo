import type React from 'react'
import { MobileLogin } from '@/components/MobileLogin'
import { RemoteServerConfig } from '@/components/RemoteServerConfig'
import { AccountSettings } from '@/components/SettingsModal/AccountSettings'
import { useTranslate } from '@/services/i18n'
import { cx, isMobile } from '@/utils'
import s from './index.module.less'

export const LoginScreen: React.FC = () => {
  const t = useTranslate()
  const mobile = isMobile()

  return (
    <div className={cx(s.Screen, mobile && s.ScreenFlat)}>
      <div className={mobile ? s.Flat : s.Card}>
        <div className={s.Header}>
          <img className={s.Logo} src="/logo.svg" alt="" />
          <h1 className={s.Title}>{t('account.loginTitle')}</h1>
          {!mobile && <p className={s.Desc}>{t('account.loginPageDesc')}</p>}
        </div>
        {mobile ? (
          <>
            <MobileLogin />
            <RemoteServerConfig />
          </>
        ) : (
          <AccountSettings standalone />
        )}
      </div>
    </div>
  )
}
