'use client'

import type React from 'react'
import type { IconType } from 'react-icons'
import { LuCheck, LuMonitor, LuMoon, LuSun } from 'react-icons/lu'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@dianwo.co/ui'
import { useTheme } from '@/context/ThemeContext'
import type { ThemeMode } from '@/lib/theme'
import s from './index.module.less'

interface ThemeOption {
  value: ThemeMode
  label: string
  Icon: IconType
}

const THEME_OPTIONS: ThemeOption[] = [
  { value: 'light', label: '浅色', Icon: LuSun },
  { value: 'dark', label: '深色', Icon: LuMoon },
  { value: 'system', label: '跟随系统', Icon: LuMonitor },
]

const ThemeToggle: React.FC = () => {
  const { theme, setTheme } = useTheme()
  const currentOption = THEME_OPTIONS.find((option) => option.value === theme) ?? THEME_OPTIONS[2]
  const CurrentIcon = currentOption.Icon

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          icon
          aria-label="切换主题"
          title={`切换主题（当前${currentOption.label}）`}
        >
          <CurrentIcon className={s.Icon} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {THEME_OPTIONS.map((option) => {
          const OptionIcon = option.Icon
          const active = option.value === theme
          return (
            <DropdownMenuItem
              key={option.value}
              onSelect={() => {
                setTheme(option.value)
              }}
            >
              <OptionIcon className={s.MenuIcon} />
              <span className={s.MenuLabel}>{option.label}</span>
              {active && <LuCheck className={s.Check} />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default ThemeToggle
