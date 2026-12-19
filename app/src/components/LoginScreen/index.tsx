import type React from 'react'
import { AccountSettings } from '@/components/SettingsModal/AccountSettings'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

export const LoginScreen: React.FC = () => {
  const t = useTranslate()

  return (
    <div className={s.Screen}>
      <div className={s.Card}>
        <div className={s.Header}>
          <img className={s.Logo} src="/logo.svg" alt="" />
          <h1 className={s.Title}>{t('account.loginTitle')}</h1>
          <p className={s.Desc}>{t('account.loginPageDesc')}</p>
        </div>
        <AccountSettings standalone />
      </div>
    </div>
  )
}
