import type React from 'react'
import { useState } from 'react'
import { Cloud, HardDrive, LogOut, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@dianwo/ui'
import { useAuth } from '@/context/AuthContext'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface AccountSettingsProps {
  standalone?: boolean
}

export const AccountSettings: React.FC<AccountSettingsProps> = ({ standalone = false }) => {
  const t = useTranslate()
  const { user, isAuthenticated, startLogin, logout } = useAuth()
  const [opening, setOpening] = useState(false)

  const handleStartLogin = async () => {
    if (opening) {
      return
    }
    setOpening(true)
    try {
      await startLogin()
    } catch (error) {
      const message = error instanceof Error ? error.message : t('common.unknown')
      toast.error(t('account.openLoginFailed', { message }))
    } finally {
      setOpening(false)
    }
  }

  const handleLogout = () => {
    logout()
    toast.success(t('account.loggedOut'))
  }

  return (
    <section className={s.Section}>
      {!standalone && (
        <div className={s.SectionHead}>
          <h3>{t('settings.tabAccount')}</h3>
          <p>{t('settings.accountDesc')}</p>
        </div>
      )}

      {!standalone && (
        <div className={cx(s.ModeCard, isAuthenticated && s.ModeCardRemote)}>
          <span className={s.ModeIcon}>
            {isAuthenticated ? <Cloud /> : <HardDrive />}
          </span>
          <div className={s.ModeText}>
            <strong>{isAuthenticated ? t('account.modeRemote') : t('account.modeLocal')}</strong>
            <small>
              {isAuthenticated ? t('account.modeRemoteDesc') : t('account.modeLocalDesc')}
            </small>
          </div>
        </div>
      )}

      {isAuthenticated ? (
        <div className={s.AccountCard}>
          <div className={s.AccountInfo}>
            <span className={s.Avatar}>
              <UserRound />
            </span>
            <div className={s.AccountText}>
              <strong>{user?.name || t('account.userName')}</strong>
              <small>{user?.phoneNumber || t('account.phoneUnset')}</small>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={handleLogout}>
            <LogOut />
            {t('account.logout')}
          </Button>
        </div>
      ) : (
        <div className={s.LoginBox}>
          <Button variant="primary" block loading={opening} onClick={() => handleStartLogin()}>
            {t('account.loginAction')}
          </Button>
        </div>
      )}
    </section>
  )
}
