'use client'

import type React from 'react'
import { useState } from 'react'
import { CircleUserIcon, KeyIcon } from '@coolicons/react/fill'
import type { AuthUser } from '@/services/auth'
import { UserAccountSettings } from '@/components/UserAccountSettings'
import { UserTokenSettings } from '@/components/UserTokenSettings'
import styles from './index.module.less'

type SettingsTab = 'account' | 'tokens'

interface UserSettingsViewProps {
  initialUser: AuthUser
  initialTab?: SettingsTab
  showMenu?: boolean
  embedded?: boolean
  title?: string
  description?: string
}

const MENU_ITEMS: Array<{
  key: SettingsTab
  label: string
  Icon: React.ComponentType<{ className?: string }>
}> = [
  { key: 'account', label: '账户', Icon: CircleUserIcon },
  { key: 'tokens', label: '令牌', Icon: KeyIcon },
]

export const UserSettingsView: React.FC<UserSettingsViewProps> = ({
  initialUser,
  initialTab = 'account',
  showMenu = true,
  embedded = false,
  title = '用户设置',
  description = '管理账号信息和访问令牌',
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab)
  const [user, setUser] = useState<AuthUser>(initialUser)

  const content = (
    <div className={styles.Layout} data-single={showMenu ? undefined : 'true'}>
      {showMenu && (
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
      )}

      <div className={styles.Panel}>
        {tab === 'account' ? (
          <UserAccountSettings user={user} onUserChange={setUser} />
        ) : (
          <UserTokenSettings />
        )}
      </div>
    </div>
  )

  if (embedded) {
    return content
  }

  return (
    <div className={styles.Page}>
      <main className={styles.Main}>
        <header className={styles.Header}>
          <h1 className={styles.Title}>{title}</h1>
          <p className={styles.Description}>{description}</p>
        </header>
        {content}
      </main>
    </div>
  )
}
