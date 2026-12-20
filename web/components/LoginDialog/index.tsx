'use client'

import type React from 'react'
import { X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@dianwo.co/ui'
import { LoginForm } from '@/components/LoginForm'
import styles from './index.module.less'

interface LoginDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const LoginDialog: React.FC<LoginDialogProps> = ({ open, onOpenChange }) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" className={styles.Content} aria-describedby={undefined}>
        <DialogTitle className={styles.Title}>登录或注册 Dianwo 英语</DialogTitle>
        <button
          type="button"
          className={styles.Close}
          aria-label="关闭登录窗口"
          onClick={() => onOpenChange(false)}
        >
          <X className={styles.CloseIcon} />
        </button>
        <LoginForm
          variant="dialog"
          onSuccess={() => {
            onOpenChange(false)
            window.location.reload()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
