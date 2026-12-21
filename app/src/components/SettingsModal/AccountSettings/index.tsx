import type React from 'react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import copy from 'copy-to-clipboard'
import { Copy, KeyRound, LogOut } from 'lucide-react'
import { FaCloud, FaHardDrive } from 'react-icons/fa6'
import { toast } from 'sonner'
import { Button, Field, Input } from '@dianwo.co/ui'
import {
  DEFAULT_REMOTE_BASE_URL,
  getRemoteBaseUrl,
  isValidRemoteBaseUrl,
  remoteAuth,
  setRemoteBaseUrl,
} from '@/api/remote'
import { UserAvatar } from '@/components/UserAvatar'
import { useAuth } from '@/context/AuthContext'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface AccountSettingsProps {
  standalone?: boolean
}

export const AccountSettings: React.FC<AccountSettingsProps> = ({ standalone = false }) => {
  const t = useTranslate()
  const queryClient = useQueryClient()
  const { session, user, isAuthenticated, startLogin, logout } = useAuth()
  const [opening, setOpening] = useState(false)
  const [serverInput, setServerInput] = useState(() => getRemoteBaseUrl())
  const accessTokenQueryKey = ['auth', 'access-token', session?.token ?? null]

  const accessTokenQuery = useQuery({
    queryKey: accessTokenQueryKey,
    queryFn: () => remoteAuth.getAccessToken(),
    enabled: isAuthenticated,
    retry: false,
  })

  const createAccessTokenMutation = useMutation({
    mutationFn: () => remoteAuth.createAccessToken(),
    onSuccess: (data) => {
      queryClient.setQueryData(accessTokenQueryKey, data)
      toast.success(t('account.accessTokenCreated'))
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : t('common.unknown')
      toast.error(t('account.accessTokenCreateFailed', { message }))
    },
  })

  const handleStartLogin = async () => {
    if (opening) {
      return
    }
    setOpening(true)
    try {
      await startLogin()
    } catch (error) {
      const message = error instanceof Error ? error.message : t('common.unknown')
      toast.error(t('account.openLoginFailed', { message }))
    } finally {
      setOpening(false)
    }
  }

  const handleLogout = () => {
    logout()
    toast.success(t('account.loggedOut'))
  }

  const handleSaveServer = () => {
    const trimmed = serverInput.trim()
    if (trimmed && !isValidRemoteBaseUrl(trimmed)) {
      toast.error(t('account.serverInvalid'))
      return
    }
    const previous = getRemoteBaseUrl()
    const next = setRemoteBaseUrl(trimmed)
    setServerInput(next)
    if (next !== previous && isAuthenticated) {
      logout()
      toast.success(t('account.serverChanged'))
      return
    }
    toast.success(t('account.serverSaved'))
  }

  const displayName = user?.name || t('account.userName')
  const contact = user?.phoneNumber || user?.email || t('account.contactUnset')
  const accessTokenUserId = accessTokenQuery.data?.userId || user?.id || ''
  const accessToken = accessTokenQuery.data?.accessToken ?? null

  const handleCreateAccessToken = () => {
    if (createAccessTokenMutation.isPending) {
      return
    }
    createAccessTokenMutation.mutate()
  }

  const handleCopy = async (value: string) => {
    try {
      const copied = await copy(value)
      if (copied) {
        toast.success(t('account.accessTokenCopied'))
      } else {
        toast.error(t('account.accessTokenCopyFailed'))
      }
    } catch {
      toast.error(t('account.accessTokenCopyFailed'))
    }
  }

  return (
    <section className={s.Section}>
      {!standalone && (
        <div className={s.SectionHead}>
          <h3>{t('settings.tabAccount')}</h3>
          <p>{t('settings.accountDesc')}</p>
        </div>
      )}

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
          <div className={s.ServerRow}>
            <Input
              id="remote-server-base-url"
              value={serverInput}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={DEFAULT_REMOTE_BASE_URL}
              onChange={(event) => setServerInput(event.target.value)}
            />
            <Button variant="secondary" size="sm" onClick={() => handleSaveServer()}>
              {t('common.save')}
            </Button>
          </div>
        </Field>
      </div>

      {!standalone && (
        <div className={cx(s.ModeCard, isAuthenticated && s.ModeCardRemote)}>
          <span className={s.ModeIcon}>{isAuthenticated ? <FaCloud /> : <FaHardDrive />}</span>
          <div className={s.ModeText}>
            <strong>{isAuthenticated ? t('account.modeRemote') : t('account.modeLocal')}</strong>
            <small>
              {isAuthenticated ? t('account.modeRemoteDesc') : t('account.modeLocalDesc')}
            </small>
          </div>
        </div>
      )}

      {isAuthenticated ? (
        <div className={s.Authenticated}>
          <div className={s.AccountCard}>
            <div className={s.AccountInfo}>
              <span className={s.Avatar}>
                <UserAvatar seed={user?.id || ''} src={user?.avatar} alt={displayName} />
              </span>
              <div className={s.AccountText}>
                <strong>{displayName}</strong>
                <small>{contact}</small>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              <LogOut />
              {t('account.logout')}
            </Button>
          </div>
          <div className={s.TokenCard}>
            <div className={s.TokenTitle}>
              <strong>{t('account.accessToken')}</strong>
              <small>{t('account.accessTokenDesc')}</small>
            </div>
            <div className={s.TokenFields}>
              <div className={s.TokenField}>
                <span>{t('account.accessTokenUserId')}</span>
                <div className={s.TokenValue}>
                  <code title={accessTokenUserId}>{accessTokenUserId}</code>
                  <button
                    type="button"
                    className={s.CopyButton}
                    title={t('account.accessTokenCopy')}
                    aria-label={t('account.accessTokenCopy')}
                    onClick={() => handleCopy(accessTokenUserId)}
                  >
                    <Copy />
                  </button>
                </div>
              </div>
              <div className={s.TokenField}>
                <span>{t('account.accessTokenValue')}</span>
                <div className={s.TokenRow}>
                  <div className={s.TokenValue}>
                    <code
                      className={cx(!accessToken && s.TokenPlaceholder)}
                      title={accessToken || undefined}
                    >
                      {accessToken || t('account.accessTokenEmpty')}
                    </code>
                    {accessToken && (
                      <button
                        type="button"
                        className={s.CopyButton}
                        title={t('account.accessTokenCopy')}
                        aria-label={t('account.accessTokenCopy')}
                        onClick={() => handleCopy(accessToken)}
                      >
                        <Copy />
                      </button>
                    )}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={createAccessTokenMutation.isPending}
                    onClick={() => handleCreateAccessToken()}
                  >
                    <KeyRound />
                    {accessToken
                      ? t('account.accessTokenRegenerate')
                      : t('account.accessTokenCreate')}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className={s.LoginBox}>
          <Button variant="primary" block loading={opening} onClick={() => handleStartLogin()}>
            {t('account.loginAction')}
          </Button>
        </div>
      )}
    </section>
  )
}
