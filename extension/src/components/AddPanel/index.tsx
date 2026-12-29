import { Button, Field, Input, Select, Textarea } from '@dianwo.co/ui'
import type React from 'react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sendMessage } from '../../messaging'
import { isValidEnglishSentence, normalizeSentence } from '../../sentence'
import {
  MAX_SENTENCE_LENGTH,
  type Collection,
  type CollectionsPayload,
  type CreateSentencePayload,
  type RectSnapshot,
} from '../../shared'
import s from './index.module.less'

interface AddPanelProps {
  text: string
  anchor: RectSnapshot | null
  onClose: () => void
}

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(Math.max(value, min), max)
}

const AddPanel: React.FC<AddPanelProps> = ({ text, anchor, onClose }) => {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const mountedRef = useRef(true)
  const [position, setPosition] = useState({ left: 0, top: 0 })
  const [sentence, setSentence] = useState(text)
  const [translation, setTranslation] = useState('')
  const [collections, setCollections] = useState<Collection[]>([])
  const [collectionsLoading, setCollectionsLoading] = useState(true)
  const [collectionsError, setCollectionsError] = useState('')
  const [selectedCollectionId, setSelectedCollectionId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<'form' | 'success'>('form')
  const [successName, setSuccessName] = useState('')

  const updatePosition = useCallback(() => {
    const element = panelRef.current
    if (!element) {
      return
    }
    const width = element.offsetWidth
    const height = element.offsetHeight
    const left = anchor
      ? clamp(anchor.left + anchor.width / 2 - width / 2, 12, window.innerWidth - width - 12)
      : clamp(window.innerWidth / 2 - width / 2, 12, window.innerWidth - width - 12)
    let top: number
    if (anchor) {
      const belowTop = anchor.bottom + 10
      const aboveTop = anchor.top - height - 10
      top = belowTop + height <= window.innerHeight - 12 ? belowTop : Math.max(12, aboveTop)
    } else {
      top = clamp(80, 12, Math.max(12, window.innerHeight - height - 12))
    }
    setPosition((current) => {
      if (current.left === left && current.top === top) {
        return current
      }
      return { left, top }
    })
  }, [anchor])

  useLayoutEffect(() => {
    updatePosition()
    const element = panelRef.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(updatePosition)
    observer.observe(element)
    window.addEventListener('resize', updatePosition)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updatePosition)
    }
  }, [updatePosition])

  useEffect(() => {
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadCollections = useCallback(async () => {
    setCollectionsLoading(true)
    setCollectionsError('')
    const response = await sendMessage<CollectionsPayload>({ type: 'list-collections' })
    if (!mountedRef.current) {
      return
    }
    setCollectionsLoading(false)
    if (!response.ok) {
      setCollections([])
      setSelectedCollectionId('')
      setCollectionsError(response.error.message)
      return
    }
    const items = response.data.collections
    setCollections(items)
    setSelectedCollectionId((current) => {
      if (items.some((item) => item.id === current)) {
        return current
      }
      return (
        items.find((item) => item.id === response.data.defaultCollectionId)?.id ??
        items[0]?.id ??
        ''
      )
    })
  }, [])

  useEffect(() => {
    loadCollections()
  }, [loadCollections])

  useEffect(() => {
    if (view !== 'success') {
      return
    }
    const timer = window.setTimeout(() => {
      onClose()
    }, 1600)
    return () => {
      window.clearTimeout(timer)
    }
  }, [view, onClose])

  const handleSubmit = async () => {
    if (submitting) {
      return
    }
    const normalized = normalizeSentence(sentence)
    if (!normalized) {
      setError('请输入要添加的英文句子')
      return
    }
    if (normalized.length > MAX_SENTENCE_LENGTH) {
      setError(`句子过长，最多 ${MAX_SENTENCE_LENGTH} 个字符`)
      return
    }
    if (!isValidEnglishSentence(normalized)) {
      setError('请选择包含英文单词的句子')
      return
    }
    if (collectionsLoading) {
      setError('集合还在加载中，请稍候')
      return
    }
    if (!selectedCollectionId) {
      setError(collectionsError || '请先选择要加入的集合')
      return
    }

    setSubmitting(true)
    setError('')
    const payload: CreateSentencePayload = {
      text: normalized,
      translation: translation.trim(),
      collectionId: selectedCollectionId,
    }
    const response = await sendMessage<{ id: string }>({ type: 'create-sentence', payload })
    if (!mountedRef.current) {
      return
    }
    setSubmitting(false)
    if (!response.ok) {
      setError(response.error.message)
      return
    }
    const collection = collections.find((item) => item.id === selectedCollectionId)
    setSuccessName(collection?.name ?? '集合')
    setView('success')
  }

  const collectionHint = (() => {
    if (collectionsLoading) {
      return '正在加载集合…'
    }
    if (collectionsError) {
      return collectionsError
    }
    if (collections.length === 0) {
      return '还没有集合，请先在 Dianwo 中创建集合后点击刷新'
    }
    const selected = collections.find((item) => item.id === selectedCollectionId)
    if (selected) {
      return `该集合已有 ${selected.sentence_count} 个句子、${selected.word_count} 个单词`
    }
    return ''
  })()

  return (
    <div
      ref={panelRef}
      className={s.Panel}
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
    >
      {view === 'form' ? (
        <div>
          <div className={s.PanelHead}>
            <div className={s.PanelTitle}>
              <span className={s.TitleMark}>
                <svg
                  className={s.Icon}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                </svg>
              </span>
              <span>添加到 Dianwo</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon
              aria-label="关闭"
              onClick={() => onClose()}
            >
              ×
            </Button>
          </div>
          <Textarea
            value={sentence}
            maxLength={MAX_SENTENCE_LENGTH}
            rows={3}
            placeholder="输入或粘贴英文句子"
            onChange={(event) => setSentence(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                handleSubmit()
              }
            }}
          />
          <div className={s.RowBetween}>
            <span className={s.Hint}>可编辑所选句子</span>
            <span className={s.Counter}>
              {sentence.length} / {MAX_SENTENCE_LENGTH}
            </span>
          </div>
          <Field className={s.Field} label="中文翻译（可选）">
            <Input
              type="text"
              value={translation}
              maxLength={1000}
              placeholder="留空也可以在 Dianwo 中生成"
              onChange={(event) => setTranslation(event.target.value)}
            />
          </Field>
          <Field
            className={s.Field}
            label="目标集合"
            labelExtra={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={collectionsLoading}
                onClick={() => {
                  if (!collectionsLoading) {
                    loadCollections()
                  }
                }}
              >
                {collectionsLoading ? '加载中…' : '刷新'}
              </Button>
            }
          >
            <Select
              value={selectedCollectionId}
              disabled={submitting || collectionsLoading || collections.length === 0}
              onChange={(event) => setSelectedCollectionId(event.target.value)}
            >
              {collectionsLoading ? <option value="">正在加载集合…</option> : null}
              {!collectionsLoading && collections.length === 0 ? (
                <option value="">{collectionsError ? '集合加载失败' : '暂无集合'}</option>
              ) : null}
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </Select>
            <div className={`${s.CollectionHint} ${collectionsError ? s.CollectionHintError : ''}`}>
              {collectionHint}
            </div>
          </Field>
          {error ? <div className={s.Status}>{error}</div> : null}
          <div className={s.Actions}>
            <Button
              type="button"
              variant="primary"
              block
              loading={submitting}
              disabled={collectionsLoading || collections.length === 0}
              onClick={() => {
                handleSubmit()
              }}
            >
              {submitting ? '添加中…' : '添加到集合'}
            </Button>
          </div>
          <div className={s.PanelFoot}>
            <span>句子会保存到所选集合</span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                sendMessage({ type: 'open-options' })
              }}
            >
              扩展设置
            </Button>
          </div>
        </div>
      ) : (
        <div className={s.Success}>
          <div className={s.SuccessIcon}>✓</div>
          <div className={s.SuccessTitle}>已添加到「{successName}」</div>
          <div className={s.SuccessDesc}>打开 Dianwo 即可查看和学习这个句子</div>
        </div>
      )}
    </div>
  )
}

export default AddPanel
