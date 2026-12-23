import type React from 'react'
import { cx } from '@/utils'
import s from './index.module.less'

export interface EditorSectionTabItem {
  key: string
  label: string
}

interface EditorSectionTabsProps {
  items: EditorSectionTabItem[]
  active: string
  onChange: (key: string) => void
  actions?: React.ReactNode
}

export const EditorSectionTabs: React.FC<EditorSectionTabsProps> = ({
  items,
  active,
  onChange,
  actions,
}) => {
  return (
    <div className={s.Tabs}>
      <div className={s.TabList} role="tablist">
        {items.map((item) => {
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active === item.key}
              className={cx(s.Tab, active === item.key && s.TabActive)}
              onClick={() => onChange(item.key)}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      {actions && <div className={s.Actions}>{actions}</div>}
    </div>
  )
}
