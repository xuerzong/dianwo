import type React from 'react'
import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  LoaderCircle,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  Waypoints,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/base/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CreateSentenceDialog } from '@/components/CreateSentenceDialog'
import { useApp } from '@/context/AppContext'
import { useSettingsModal } from '@/context/SettingsModalContext'
import { useTranslate } from '@/services/i18n'
import type { Sentence } from '@/types'
import { cx, formatDate, formatPercent } from '@/utils'
import s from './index.module.less'

const LibraryPage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const { models, modelsLoading } = useApp()
  const { openSettings } = useSettingsModal()
  const stanzaReady = models?.stanza.available ?? false
  const ttsReady = models?.kokoro.available ?? false

  const [sentences, setSentences] = useState<Sentence[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Sentence | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [savedHint, setSavedHint] = useState(false)

  const loadSentences = useCallback(async () => {
    setListLoading(true)
    try {
      const next = await api.listSentences()
      setSentences(next)
      setListError(null)
    } catch (error) {
      setListError(
        error instanceof ApiError
          ? error.message
          : t('library.loadFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    } finally {
      setListLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadSentences()
  }, [loadSentences])

  useEffect(() => {
    if (!savedHint) return
    const timer = window.setTimeout(() => setSavedHint(false), 2200)
    return () => window.clearTimeout(timer)
  }, [savedHint])

  const handleDelete = async (sentence: Sentence) => {
    setDeletingId(sentence.id)
    try {
      await api.deleteSentence(sentence.id)
      setSentences((previous) => previous.filter((item) => item.id !== sentence.id))
      setDeleteTarget(null)
    } catch (error) {
      setDeleteTarget(null)
      setListError(
        error instanceof ApiError
          ? error.message
          : t('library.deleteFailed', {
              message: error instanceof Error ? error.message : t('common.unknown'),
            })
      )
    } finally {
      setDeletingId(null)
    }
  }

  const handleCreated = (sentence: Sentence, startPractice: boolean) => {
    setSentences((previous) => [sentence, ...previous])
    setSavedHint(true)
    if (startPractice) {
      navigate(`/practice/${sentence.id}`)
    }
  }

  const totalPractice = sentences.reduce((sum, item) => sum + item.practice_count, 0)
  const showSetupBanner = !modelsLoading && (!stanzaReady || !ttsReady)

  return (
    <div className={s.Page}>
      <div className={s.Toolbar}>
        <div className={s.ToolbarMeta}>
          <Button variant="ghost" size="sm" onClick={() => navigate('/')}>
            <ArrowLeft size={15} />
            {t('library.backHome')}
          </Button>
          <span className={s.Count}>{t('library.listCount', { count: sentences.length })}</span>
          <span className={s.CountHint}>
            {t('library.practiceCount', { count: totalPractice })}
          </span>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus size={16} />
          {t('library.newTitle')}
        </Button>
      </div>

      {showSetupBanner && (
        <section className={s.Banner}>
          <div className={s.BannerIcon}>
            <AlertCircle size={18} />
          </div>
          <div className={s.BannerBody}>
            {!stanzaReady && <p>{t('library.stanzaMissingBanner')}</p>}
            {!ttsReady && <p>{t('library.ttsMissingBanner')}</p>}
          </div>
          <Button variant="soft" size="sm" onClick={() => openSettings('models')}>
            {t('library.goModels')}
          </Button>
        </section>
      )}

      {listError && (
        <div className={s.Banner}>
          <div className={s.BannerIcon}>
            <AlertCircle size={18} />
          </div>
          <div className={s.BannerBody}>
            <p>{listError}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={loadSentences}>
            {t('common.retry')}
          </Button>
        </div>
      )}

      {savedHint && (
        <p className={s.SuccessText}>
          <CheckCircle2 size={14} />
          {t('library.savedHint')}
        </p>
      )}

      {listLoading && (
        <div className={s.SkeletonList}>
          {[0, 1, 2].map((item) => (
            <div key={item} className={s.SkeletonCard} />
          ))}
        </div>
      )}

      {!listLoading && sentences.length === 0 && (
        <div className={s.Empty}>
          <div className={s.EmptyIcon}>
            <BookOpen size={26} strokeWidth={1.6} />
          </div>
          <h3>{t('library.emptyTitle')}</h3>
          <p>{t('library.emptyDesc')}</p>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} />
            {t('library.newTitle')}
          </Button>
        </div>
      )}

      {!listLoading && sentences.length > 0 && (
        <div className={s.CardList}>
          {sentences.map((sentence) => (
            <article key={sentence.id} className={s.SentenceCard}>
              <div className={s.SentenceTop}>
                <div className={s.SentenceMain}>
                  <p className={s.SentenceText}>{sentence.text}</p>
                  {sentence.translation && <p className={s.Translation}>{sentence.translation}</p>}
                  <div className={s.ChunkList}>
                    {sentence.chunks.slice(0, 4).map((chunk) => (
                      <span key={chunk.index} className={s.ChunkPill}>
                        {chunk.text}
                      </span>
                    ))}
                    {sentence.chunks.length > 4 && (
                      <span className={cx(s.ChunkPill, s.ChunkMore)}>
                        {t('library.moreChunks', {
                          count: sentence.chunks.length - 4,
                        })}
                      </span>
                    )}
                  </div>
                  <div className={s.Stats}>
                    <span>
                      <Waypoints size={13} />
                      {t('library.chunks', { count: sentence.chunks.length })}
                    </span>
                    <span>
                      <Play size={13} />
                      {t('library.steps', { count: sentence.units.length })}
                    </span>
                    <span>
                      <CheckCircle2 size={13} />
                      {t('library.practiceCount', {
                        count: sentence.practice_count,
                      })}
                    </span>
                    <span>
                      <Sparkles size={13} />
                      {t('library.bestAccuracy', {
                        value: formatPercent(sentence.best_accuracy),
                      })}
                    </span>
                    <span>
                      <Volume2 size={13} />
                      {sentence.last_practiced_at
                        ? t('library.lastPracticed', {
                            value: formatDate(sentence.last_practiced_at),
                          })
                        : t('library.neverPracticed')}
                    </span>
                  </div>
                </div>

                <div className={s.CardActions}>
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={() => navigate(`/practice/${sentence.id}`)}
                  >
                    <Play size={14} />
                    {t('library.practice')}
                  </Button>
                  <Button
                    variant="ghost"
                    icon
                    size="sm"
                    title={t('common.delete')}
                    disabled={deletingId === sentence.id}
                    onClick={() => setDeleteTarget(sentence)}
                  >
                    {deletingId === sentence.id ? (
                      <LoaderCircle size={15} className={s.Spin} />
                    ) : (
                      <Trash2 size={15} />
                    )}
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <CreateSentenceDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={handleCreated}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('library.deleteTitle')}
        description={t('library.deleteConfirm')}
        confirmLabel={t('common.delete')}
        danger
        busy={deletingId !== null}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget)
        }}
      />
    </div>
  )
}

export default LibraryPage
