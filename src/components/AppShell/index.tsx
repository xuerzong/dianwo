import type React from 'react'
import { useEffect } from 'react'
import { Settings2 } from 'lucide-react'
import { Outlet, useLocation } from 'react-router-dom'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

export const AppShell: React.FC = () => {
  const t = useTranslate()
  const { pathname } = useLocation()
  const { openSettings } = useSettingsModal()
  const hideSettingsButton = pathname.startsWith('/practice/')

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])

  return (
    <div className={s.Shell}>
      <main className={s.Main}>
        <Outlet />
      </main>

      {!hideSettingsButton && (
        <button
          className={s.SettingsButton}
          onClick={() => openSettings('appearance')}
          title={t('nav.settings')}
          aria-label={t('nav.settings')}
        >
          <Settings2 size={19} />
        </button>
      )}
    </div>
  )
}
