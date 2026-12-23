import type React from 'react'
import SettingsPage from '@/pages/Settings'
import { useSettingsModal } from '@/context/SettingsModalContext'
import s from './index.module.less'

export const MobileSettingsOverlay: React.FC = () => {
  const { mobileSettingsOverlay } = useSettingsModal()
  if (!mobileSettingsOverlay) {
    return null
  }
  return (
    <div className={s.Overlay}>
      <SettingsPage />
    </div>
  )
}
