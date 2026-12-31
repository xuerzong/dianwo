'use client'

import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import GuideFrame from '@/components/GuideFrame'
import GuidePreview from '@/components/GuidePreview'
import { guideSceneFromComponent } from '@/guide-runtime/scenes'
import s from './index.module.less'

interface GuideEmbedProps {
  name: keyof typeof guideSceneFromComponent
  compact?: boolean
}

const DESIGN_WIDTH = 1280
const DESIGN_HEIGHT = 800

const GuideEmbed: React.FC<GuideEmbedProps> = ({ name, compact = false }) => {
  const scene = guideSceneFromComponent[name]
  const frameRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [shouldLoad, setShouldLoad] = useState(false)
  const [loaded, setLoaded] = useState(false)

  const handleReady = useCallback(() => {
    setLoaded(true)
  }, [])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) {
      return
    }
    const update = () => {
      const width = frame.clientWidth
      if (width > 0) {
        setScale(width / DESIGN_WIDTH)
      }
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(frame)
    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) {
      return
    }
    const maybeLoad = () => {
      const rect = frame.getBoundingClientRect()
      if (rect.bottom >= -320 && rect.top <= window.innerHeight + 320) {
        setShouldLoad(true)
      }
    }
    maybeLoad()
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShouldLoad(true)
        }
      },
      { rootMargin: '320px 0px', threshold: 0 }
    )
    observer.observe(frame)
    return () => {
      observer.disconnect()
    }
  }, [])

  return (
    <GuideFrame compact={compact} loading={!loaded}>
      <div
        ref={frameRef}
        className={s.Viewport}
        style={{ height: `${DESIGN_HEIGHT * scale}px` }}
      >
        <div
          className={s.Preview}
          style={{
            width: `${DESIGN_WIDTH}px`,
            height: `${DESIGN_HEIGHT}px`,
            transform: `scale(${scale})`,
          }}
        >
          {shouldLoad ? <GuidePreview scene={scene} onReady={handleReady} /> : null}
        </div>
      </div>
    </GuideFrame>
  )
}

export const GuideHome: React.FC = () => {
  return <GuideEmbed name="GuideHome" />
}

export const GuideHomeLocal: React.FC = () => {
  return <GuideEmbed name="GuideHomeLocal" />
}

export const GuideHomeCalendar: React.FC = () => {
  return <GuideEmbed name="GuideHomeCalendar" />
}

export const GuideHomeReviewMode: React.FC = () => {
  return <GuideEmbed name="GuideHomeReviewMode" />
}

export const GuideCollectionsList: React.FC = () => {
  return <GuideEmbed name="GuideCollectionsList" />
}

export const GuideCollectionCreateDialog: React.FC = () => {
  return <GuideEmbed name="GuideCollectionCreateDialog" />
}

export const GuideCollectionCreateFilled: React.FC = () => {
  return <GuideEmbed name="GuideCollectionCreateFilled" />
}

export const GuideCollectionsCreated: React.FC = () => {
  return <GuideEmbed name="GuideCollectionsCreated" />
}

export const GuideCollectionEmpty: React.FC = () => {
  return <GuideEmbed name="GuideCollectionEmpty" />
}

export const GuideCollectionMoreMenu: React.FC = () => {
  return <GuideEmbed name="GuideCollectionMoreMenu" />
}

export const GuideCollectionFull: React.FC = () => {
  return <GuideEmbed name="GuideCollectionFull" />
}

export const GuideCollectionAfterReview: React.FC = () => {
  return <GuideEmbed name="GuideCollectionAfterReview" />
}

export const GuideSentenceNewEmpty: React.FC = () => {
  return <GuideEmbed name="GuideSentenceNewEmpty" />
}

export const GuideSentenceTyped: React.FC = () => {
  return <GuideEmbed name="GuideSentenceTyped" />
}

export const GuideSentenceZhEn: React.FC = () => {
  return <GuideEmbed name="GuideSentenceZhEn" />
}

export const GuideSentenceSpacyPreview: React.FC = () => {
  return <GuideEmbed name="GuideSentenceSpacyPreview" />
}

export const GuideSentenceManualChunk: React.FC = () => {
  return <GuideEmbed name="GuideSentenceManualChunk" />
}

export const GuideSentenceDetail: React.FC = () => {
  return <GuideEmbed name="GuideSentenceDetail" />
}

export const GuideWordNewEmpty: React.FC = () => {
  return <GuideEmbed name="GuideWordNewEmpty" />
}

export const GuideWordNewFilled: React.FC = () => {
  return <GuideEmbed name="GuideWordNewFilled" />
}

export const GuideWordDetail: React.FC = () => {
  return <GuideEmbed name="GuideWordDetail" />
}

export const GuideWordMoreMenu: React.FC = () => {
  return <GuideEmbed name="GuideWordMoreMenu" />
}

export const GuideWordEditor: React.FC = () => {
  return <GuideEmbed name="GuideWordEditor" />
}

export const GuideWordEditorInflections: React.FC = () => {
  return <GuideEmbed name="GuideWordEditorInflections" />
}

export const GuidePhraseNewEmpty: React.FC = () => {
  return <GuideEmbed name="GuidePhraseNewEmpty" />
}

export const GuidePhraseNewFilled: React.FC = () => {
  return <GuideEmbed name="GuidePhraseNewFilled" />
}

export const GuidePracticeStart: React.FC = () => {
  return <GuideEmbed name="GuidePracticeStart" />
}

export const GuidePracticeTyping: React.FC = () => {
  return <GuideEmbed name="GuidePracticeTyping" />
}

export const GuidePracticeHint: React.FC = () => {
  return <GuideEmbed name="GuidePracticeHint" />
}

export const GuidePracticeLeave: React.FC = () => {
  return <GuideEmbed name="GuidePracticeLeave" />
}

export const GuideReviewMode: React.FC = () => {
  return <GuideEmbed name="GuideReviewMode" />
}

export const GuideReviewFront: React.FC = () => {
  return <GuideEmbed name="GuideReviewFront" />
}

export const GuideReviewWordFront: React.FC = () => {
  return <GuideEmbed name="GuideReviewWordFront" />
}

export const GuideReviewBack: React.FC = () => {
  return <GuideEmbed name="GuideReviewBack" />
}

export const GuideSpellStart: React.FC = () => {
  return <GuideEmbed name="GuideSpellStart" />
}

export const GuideSpellTyped: React.FC = () => {
  return <GuideEmbed name="GuideSpellTyped" />
}

export const GuideSpellPhrase: React.FC = () => {
  return <GuideEmbed name="GuideSpellPhrase" />
}

export const GuideSyncConfirm: React.FC = () => {
  return <GuideEmbed name="GuideSyncConfirm" />
}

export const GuideSyncing: React.FC = () => {
  return <GuideEmbed name="GuideSyncing" />
}

export const GuideSettingsLoginEntry: React.FC = () => {
  return <GuideEmbed name="GuideSettingsLoginEntry" />
}

export const GuideSettingsAccount: React.FC = () => {
  return <GuideEmbed name="GuideSettingsAccount" />
}

export const GuideSettingsAppearance: React.FC = () => {
  return <GuideEmbed name="GuideSettingsAppearance" />
}

export const GuideSettingsSound: React.FC = () => {
  return <GuideEmbed name="GuideSettingsSound" />
}

export const GuideSettingsModels: React.FC = () => {
  return <GuideEmbed name="GuideSettingsModels" />
}

export const GuideSettingsModelsLlm: React.FC = () => {
  return <GuideEmbed name="GuideSettingsModelsLlm" />
}

export const GuideSettingsKeyboard: React.FC = () => {
  return <GuideEmbed name="GuideSettingsKeyboard" />
}

export const GuideSettingsSync: React.FC = () => {
  return <GuideEmbed name="GuideSettingsSync" />
}

export const GuideSettingsUpdates: React.FC = () => {
  return <GuideEmbed name="GuideSettingsUpdates" />
}

export const GuideLoginCurrentAccount: React.FC = () => {
  return <GuideEmbed name="GuideLoginCurrentAccount" compact />
}

export const GuideLoginPassword: React.FC = () => {
  return <GuideEmbed name="GuideLoginPassword" compact />
}

export const GuideLoginOtp: React.FC = () => {
  return <GuideEmbed name="GuideLoginOtp" compact />
}

export const GuideExportDone: React.FC = () => {
  return <GuideEmbed name="GuideExportDone" />
}

export const GuideImportDialog: React.FC = () => {
  return <GuideEmbed name="GuideImportDialog" />
}
