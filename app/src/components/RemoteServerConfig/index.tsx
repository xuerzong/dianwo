import type React from 'react'
import { useEffect, useState } from 'react'
import { ChevronDown, ChevronLeft } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Field,
  Input,
} from '@dianwo.co/ui'
import {
  DEFAULT_REMOTE_BASE_URL,
  getRemoteBaseUrl,
  isValidRemoteBaseUrl,
  setRemoteBaseUrl,
} from '@/api/remote'
import { useAuth } from '@/context/AuthContext'
import { useIsMobileViewport } from '@/hooks/useIsMobileViewport'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

export const RemoteServerConfig: React.FC = () => {
  const t = useTranslate()
  const { isAuthenticated, logout } = useAuth()
  const mobile = useIsMobileViewport()
  const [open, setOpen] = useState(false)
  const [savedUrl, setSavedUrl] = useState(() => getRemoteBaseUrl())
  const [draft, setDraft] = useState(savedUrl)

  useEffect(() => {
    if (!open) {
      return
    }
    setDraft(savedUrl)
  }, [open, savedUrl])

  const handleSaveServer = () => {
    const trimmed = draft.trim()
    if (trimmed && !isValidRemoteBaseUrl(trimmed)) {
      toast.error(t('account.serverInvalid'))
      return
    }
    const previous = getRemoteBaseUrl()
    const next = setRemoteBaseUrl(trimmed)
    setSavedUrl(next)
    setDraft(next)
    setOpen(false)
    if (next !== previous && isAuthenticated) {
      logout()
      toast.success(t('account.serverChanged'))
      return
    }
    toast.success(t('account.serverSaved'))
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    handleSaveServer()
  }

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
      placeholder={DEFAULT_REMOTE_BASE_URL}
      onChange={(event) => setDraft(event.target.value)}
    />
  )

  return (
    <div className={s.SubSection}>
      <div className={s.SubHead}>
        <h4>{t('account.serverTitle')}</h4>
        <p>{t('account.serverDesc')}</p>
      </div>
      <Field
        label={t('account.serverBaseUrl')}
        htmlFor="remote-server-base-url"
        hint={t('account.serverBaseUrlHint', { defaultUrl: DEFAULT_REMOTE_BASE_URL })}
      >
        <button
          type="button"
          id="remote-server-base-url"
          className={s.Trigger}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <span className={s.Value}>{savedUrl}</span>
          <ChevronDown className={s.TriggerIcon} />
        </button>
      </Field>

      <Dialog open={open} onOpenChange={setOpen} mobilePresentation="page">
        <DialogContent size="lg" className={s.Dialog} aria-describedby={undefined}>
          <DialogTitle className="sr-only">{t('account.serverBaseUrl')}</DialogTitle>
          {mobile ? (
            <form className={s.MobilePage} onSubmit={handleSubmit}>
              <div className={s.MobileHeader}>
                <button
                  type="button"
                  className={s.MobileBack}
                  onClick={() => setOpen(false)}
                  aria-label={t('common.back')}
                >
                  <ChevronLeft />
                </button>
                <div className={s.MobileInputBox}>{urlInput}</div>
              </div>
              <div className={s.MobileBody}>
                <p className={s.Hint}>
                  {t('account.serverBaseUrlHint', { defaultUrl: DEFAULT_REMOTE_BASE_URL })}
                </p>
                <Button type="submit" variant="primary" size="lg" block>
                  {t('common.save')}
                </Button>
              </div>
            </form>
          ) : (
            <form className={s.DesktopForm} onSubmit={handleSubmit}>
              <div className={s.DesktopHeader}>{urlInput}</div>
              <div className={s.DesktopBody}>
                <p className={s.Hint}>
                  {t('account.serverBaseUrlHint', { defaultUrl: DEFAULT_REMOTE_BASE_URL })}
                </p>
                <div className={s.DesktopActions}>
                  <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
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
    </div>
  )
}
