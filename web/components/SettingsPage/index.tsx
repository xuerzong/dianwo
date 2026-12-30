import type React from 'react'
import styles from './index.module.less'

interface SettingsPageProps {
  title: string
  description: string
}

export const SettingsPage: React.FC<React.PropsWithChildren<SettingsPageProps>> = ({
  title,
  description,
  children,
}) => {
  return (
    <div className={styles.Page}>
      <header className={styles.Header}>
        <h1 className={styles.Title}>{title}</h1>
        <p className={styles.Description}>{description}</p>
      </header>
      <div className={styles.Body}>{children}</div>
    </div>
  )
}
