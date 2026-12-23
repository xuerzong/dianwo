'use client'

import type React from 'react'
import { useState } from 'react'
import { KeyRound, UserRound } from 'lucide-react'
import type { AuthUser } from '@/services/auth'
import { UserAccountSettings } from '@/components/UserAccountSettings'
import { UserTokenSettings } from '@/components/UserTokenSettings'
import styles from './index.module.less'

type SettingsTab = 'account' | 'tokens'

interface UserSettingsViewProps {
  initialUser: AuthUser
}

const MENU_ITEMS: Array<{
  key: SettingsTab
  label: string
  Icon: React.ComponentType<{ className?: string }>
}> = [
  { key: 'account', label: '账户', Icon: UserRound },
  { key: 'tokens', label: '令牌', Icon: KeyRound },
]

export const UserSettingsView: React.FC<UserSettingsViewProps> = ({ initialUser }) => {
  const [tab, setTab] = useState<SettingsTab>('account')
  const [user, setUser] = useState<AuthUser>(initialUser)

  return (
    <div className={styles.Page}>
      <main className={styles.Main}>
        <header className={styles.Header}>
          <h1 className={styles.Title}>用户设置</h1>
          <p className={styles.Description}>管理账号信息和访问令牌</p>
        </header>

        <div className={styles.Layout}>
          <nav className={styles.Menu} aria-label="设置菜单">
            {MENU_ITEMS.map((item) => {
              const Icon = item.Icon
              return (
                <button
                  key={item.key}
                  type="button"
                  className={styles.MenuButton}
                  data-active={tab === item.key ? 'true' : undefined}
                  aria-current={tab === item.key ? 'page' : undefined}
                  onClick={() => setTab(item.key)}
                >
                  <Icon className={styles.MenuIcon} />
                  {item.label}
                </button>
              )
            })}
          </nav>

          <div className={styles.Panel}>
            {tab === 'account' ? (
              <UserAccountSettings user={user} onUserChange={setUser} />
            ) : (
              <UserTokenSettings />
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
