import type React from 'react'
import { useEffect, useState } from 'react'
import { useInRouterContext } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Dialog, DialogContent, DialogTitle, Input } from '@dianwo.co/ui'
import {
  DEFAULT_REMOTE_BASE_URL,
  getRemoteBaseUrl,
  isValidRemoteBaseUrl,
  setRemoteBaseUrl,
} from '@/api/remote'
import { BackButton } from '@/components/BackButton'
import { useAuth } from '@/context/AuthContext'
import { useDialogRoute } from '@/hooks/useDialogRoute'
import { useIsMobileViewport } from '@/hooks/useIsMobileViewport'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

interface RemoteServerConfigViewProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const RemoteServerConfigView: React.FC<RemoteServerConfigViewProps> = ({ open, onOpenChange }) => {
  const t = useTranslate()
  const { isAuthenticated, logout } = useAuth()
  const isMobileViewport = useIsMobileViewport()
  const [savedUrl, setSavedUrl] = useState(() => getRemoteBaseUrl())
  const [draft, setDraft] = useState(savedUrl)

  useEffect(() => {
    if (!open) {
      return
    }
    setDraft(savedUrl)
  }, [open, savedUrl])

  const handleSaveServer = async () => {
    const trimmed = draft.trim()
    if (trimmed && !isValidRemoteBaseUrl(trimmed)) {
      toast.error(t('account.serverInvalid'))
      return
    }
    const previous = getRemoteBaseUrl()
    const next = setRemoteBaseUrl(trimmed)
    setSavedUrl(next)
    setDraft(next)
    onOpenChange(false)
    if (next !== previous && isAuthenticated) {
      try {
        await logout()
        toast.success(t('account.serverChanged'))
      } catch (error) {
        const message = error instanceof Error ? error.message : t('common.unknown')
        toast.error(t('account.logoutFailed', { message }))
      }
      return
    }
    toast.success(t('account.serverSaved'))
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    handleSaveServer()
  }

  const serverHint = t('account.serverBaseUrlHint', { defaultUrl: DEFAULT_REMOTE_BASE_URL })
  const hint = <p className={s.Hint}>{serverHint}</p>

  const urlInput = (
    <Input
      id="remote-server-base-url-input"
      value={draft}
      type="url"
      inputMode="url"
      lang="en"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      autoFocus
      aria-label={t('account.serverBaseUrl')}
      placeholder={DEFAULT_REMOTE_BASE_URL}
      onChange={(event) => setDraft(event.target.value)}
    />
  )

  return (
    <>
      <button
        type="button"
        className={s.Row}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => onOpenChange(true)}
      >
        <span className={s.RowLabel}>{t('account.serverRequestUrl')}</span>
        <span className={s.RowValue}>{savedUrl}</span>
        <ChevronRight className={s.RowIcon} />
      </button>

      <Dialog open={open} onOpenChange={onOpenChange} mobilePresentation="page">
        <DialogContent size="lg" className={s.Dialog} aria-describedby={undefined}>
          {isMobileViewport ? (
            <form className={s.MobilePage} onSubmit={handleSubmit}>
              <div className={s.MobileHeader}>
                <BackButton onClick={() => onOpenChange(false)} />
                <DialogTitle>{t('account.serverTitle')}</DialogTitle>
              </div>
              <div className={s.MobileBody}>
                <p className={s.DialogDesc}>{t('account.serverDesc')}</p>
                <div className={s.MobileInputBox}>{urlInput}</div>
                {hint}
                <Button type="submit" variant="primary" size="lg" block>
                  {t('common.save')}
                </Button>
              </div>
            </form>
          ) : (
            <form className={s.DesktopForm} onSubmit={handleSubmit}>
              <div className={s.DesktopBody}>
                <div className={s.DialogHead}>
                  <DialogTitle>{t('account.serverTitle')}</DialogTitle>
                  <p className={s.DialogDesc}>{t('account.serverDesc')}</p>
                </div>
                {urlInput}
                {hint}
                <div className={s.DesktopActions}>
                  <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button type="submit" variant="primary">
                    {t('common.save')}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

const RemoteServerConfigRouted: React.FC = () => {
  const dialog = useDialogRoute('server')
  return (
    <RemoteServerConfigView
      open={dialog.open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          dialog.openDialog()
        } else {
          dialog.closeDialog()
        }
      }}
    />
  )
}

const RemoteServerConfigLocal: React.FC = () => {
  const [open, setOpen] = useState(false)
  return <RemoteServerConfigView open={open} onOpenChange={setOpen} />
}

export const RemoteServerConfig: React.FC = () => {
  const inRouter = useInRouterContext()
  if (inRouter) {
    return <RemoteServerConfigRouted />
  }
  return <RemoteServerConfigLocal />
}
