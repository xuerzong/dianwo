import { Button, Field, Input, PasswordInput, Select, Switch } from '@dianwo.co/ui/components'
import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isValidBaseUrl } from '../../config'
import { sendMessage } from '../../messaging'
import {
  DEFAULT_BASE_URL,
  type Collection,
  type CollectionsPayload,
  type ExtensionConfig,
} from '../../shared'
import BrandLogo from '../BrandLogo'
import s from './index.module.less'

type StatusType = 'info' | 'success' | 'error'

interface StatusState {
  message: string
  type: StatusType
}

const PopupApp: React.FC = () => {
  const mountedRef = useRef(true)
  const [baseUrl, setBaseUrl] = useState('')
  const [userId, setUserId] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [saving, setSaving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [togglingEnabled, setTogglingEnabled] = useState(false)
  const [status, setStatus] = useState<StatusState | null>(null)
  const [collections, setCollections] = useState<Collection[]>([])
  const [defaultCollectionId, setDefaultCollectionId] = useState('')
  const [collectionError, setCollectionError] = useState('')

  useEffect(() => {
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadCollections = useCallback(
    async (fromUser: boolean): Promise<CollectionsPayload | null> => {
      setRefreshing(true)
      setCollectionError('')
      const response = await sendMessage<CollectionsPayload>({ type: 'list-collections' })
      if (!mountedRef.current) {
        return null
      }
      setRefreshing(false)
      if (!response.ok) {
        setCollections([])
        setDefaultCollectionId('')
        setCollectionError(response.error.message)
        if (fromUser) {
          setStatus({ message: response.error.message, type: 'error' })
        }
        return null
      }
      setCollections(response.data.collections)
      setDefaultCollectionId(response.data.defaultCollectionId)
      if (fromUser) {
        setStatus({
          message: `已加载 ${response.data.collections.length} 个集合`,
          type: 'success',
        })
      }
      return response.data
    },
    []
  )

  useEffect(() => {
    let active = true
    const init = async () => {
      const response = await sendMessage<ExtensionConfig>({ type: 'get-config' })
      if (!active) {
        return
      }
      if (!response.ok) {
        setStatus({ message: response.error.message, type: 'error' })
        return
      }
      const config = response.data
      setBaseUrl(config.baseUrl)
      setUserId(config.userId)
      setAccessToken(config.accessToken)
      setDefaultCollectionId(config.defaultCollectionId)
      setEnabled(config.enabled)
      if (config.userId && config.accessToken) {
        await loadCollections(false)
      }
    }
    init()
    return () => {
      active = false
    }
  }, [loadCollections])

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedBaseUrl = baseUrl.trim()
    const trimmedUserId = userId.trim()
    const trimmedToken = accessToken.trim()
    if (!isValidBaseUrl(trimmedBaseUrl)) {
      setStatus({
        message: `请输入有效的服务器地址，例如 ${DEFAULT_BASE_URL}`,
        type: 'error',
      })
      return
    }
    if (!trimmedUserId) {
      setStatus({ message: '请填写用户 ID', type: 'error' })
      return
    }
    if (!trimmedToken) {
      setStatus({ message: '请填写 Access Token', type: 'error' })
      return
    }

    setSaving(true)
    setStatus({ message: '正在保存并连接服务器…', type: 'info' })
    const saved = await sendMessage<ExtensionConfig>({
      type: 'save-config',
      config: {
        baseUrl: trimmedBaseUrl,
        userId: trimmedUserId,
        accessToken: trimmedToken,
      },
    })
    if (!mountedRef.current) {
      return
    }
    if (!saved.ok) {
      setSaving(false)
      setStatus({ message: saved.error.message, type: 'error' })
      return
    }
    setBaseUrl(saved.data.baseUrl)
    setUserId(saved.data.userId)
    setAccessToken(saved.data.accessToken)
    setDefaultCollectionId(saved.data.defaultCollectionId)
    setEnabled(saved.data.enabled)

    const payload = await loadCollections(false)
    if (!mountedRef.current) {
      return
    }
    setSaving(false)
    if (payload) {
      setStatus({
        message: `连接成功，共 ${payload.collections.length} 个集合`,
        type: 'success',
      })
    } else {
      setStatus({
        message: '配置已保存，但暂时无法加载集合，请检查凭证或服务器地址',
        type: 'error',
      })
    }
  }

  const handleToggleEnabled = async () => {
    if (togglingEnabled) {
      return
    }
    const next = !enabled
    setEnabled(next)
    setTogglingEnabled(true)
    const response = await sendMessage<ExtensionConfig>({
      type: 'save-config',
      config: { enabled: next },
    })
    if (!mountedRef.current) {
      return
    }
    setTogglingEnabled(false)
    if (!response.ok) {
      setEnabled(!next)
      setStatus({ message: response.error.message, type: 'error' })
      return
    }
    setEnabled(response.data.enabled)
    setStatus({
      message: response.data.enabled ? '已开启' : '已关闭',
      type: 'success',
    })
  }

  const handleRefresh = async () => {
    if (refreshing || saving) {
      return
    }
    await loadCollections(true)
  }

  const handleCollectionChange = async (value: string) => {
    const previous = defaultCollectionId
    setDefaultCollectionId(value)
    const response = await sendMessage<ExtensionConfig>({
      type: 'save-config',
      config: { defaultCollectionId: value },
    })
    if (!mountedRef.current) {
      return
    }
    if (!response.ok) {
      setDefaultCollectionId(previous)
      setStatus({ message: response.error.message, type: 'error' })
    }
  }

  const getCollectionHint = (): string => {
    if (refreshing) {
      return '正在加载集合…'
    }
    if (collectionError) {
      return collectionError
    }
    if (collections.length === 0) {
      return '还没有集合，请先在 Dianwo 中创建集合'
    }
    const selected = collections.find((item) => item.id === defaultCollectionId)
    if (selected) {
      return `划词时默认加入「${selected.name}」`
    }
    return `共 ${collections.length} 个集合，划词时默认选择第一个`
  }

  const statusClass = (() => {
    if (!status) {
      return ''
    }
    if (status.type === 'success') {
      return s.StatusSuccess
    }
    if (status.type === 'error') {
      return s.StatusError
    }
    return s.StatusInfo
  })()

  return (
    <div className={s.Page}>
      <header className={s.Header}>
        <BrandLogo />
        <div className={s.SwitchGroup}>
          <span className={s.SwitchLabel}>{enabled ? '已开启' : '已关闭'}</span>
          <Switch
            variant="gradient"
            checked={enabled}
            disabled={togglingEnabled}
            aria-label={enabled ? '关闭 Dianwo' : '开启 Dianwo'}
            onCheckedChange={() => {
              handleToggleEnabled()
            }}
          />
        </div>
      </header>

      <main className={s.Main}>
        <form className={s.Card} noValidate onSubmit={handleSave}>
          <Field className={s.Field} label="服务器地址" htmlFor="baseUrl">
            <Input
              id="baseUrl"
              type="url"
              value={baseUrl}
              placeholder={DEFAULT_BASE_URL}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setBaseUrl(event.target.value)}
            />
          </Field>
          <Field className={s.Field} label="用户 ID" htmlFor="userId">
            <Input
              id="userId"
              type="text"
              value={userId}
              placeholder="在 Dianwo 设置 → 账号中查看"
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setUserId(event.target.value)}
            />
          </Field>
          <Field className={s.Field} label="Access Token" htmlFor="accessToken">
            <PasswordInput
              id="accessToken"
              value={accessToken}
              placeholder="以 dwa_ 开头的令牌"
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setAccessToken(event.target.value)}
            />
          </Field>
          <Button type="submit" variant="primary" block loading={saving}>
            {saving ? '连接中…' : '保存并连接'}
          </Button>
          {status ? <div className={`${s.Status} ${statusClass}`}>{status.message}</div> : null}
        </form>

        <section className={s.Card}>
          <div className={s.SectionHead}>
            <div>
              <h2 className={s.SectionTitle}>默认集合</h2>
              <p className={s.SectionDesc}>划词后默认选中该集合</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={refreshing}
              disabled={refreshing || saving}
              onClick={() => {
                handleRefresh()
              }}
            >
              {refreshing ? '加载中…' : '刷新'}
            </Button>
          </div>
          <Select
            id="defaultCollection"
            value={defaultCollectionId}
            disabled={refreshing || saving || collections.length === 0}
            onChange={(event) => {
              handleCollectionChange(event.target.value)
            }}
          >
            {collections.length === 0 ? (
              <option value="">
                {collectionError ? '集合加载失败' : refreshing ? '正在加载集合…' : '暂无集合'}
              </option>
            ) : null}
            {collections.length > 0 ? <option value="">不设置默认集合</option> : null}
            {collections.map((collection) => (
              <option key={collection.id} value={collection.id}>
                {collection.name}
              </option>
            ))}
          </Select>
          <p className={`${s.Hint} ${collectionError ? s.HintError : ''}`}>{getCollectionHint()}</p>
        </section>

        <div className={s.Tip}>
          <strong className={s.TipTitle}>如何获取凭证？</strong>
          <span>在 Dianwo 桌面端「设置 → 账号 → Access Token」创建令牌，并复制用户 ID。</span>
        </div>
      </main>
    </div>
  )
}

export default PopupApp
