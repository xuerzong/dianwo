import React, { forwardRef, useId, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const AudiosId = 'audios-portal'

export const Audio = forwardRef<HTMLAudioElement, React.ComponentProps<'audio'>>((props, ref) => {
  const id = useId()
  const [portalEle, setPortalEle] = useState<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    let ele = document.getElementById(AudiosId) as HTMLDivElement
    if (!ele) {
      ele = document.createElement('div')
      ele.id = AudiosId
      document.body.appendChild(ele)
    }
    setPortalEle(ele)
  }, [])
  if (!portalEle) {
    return null
  }
  return createPortal(
    <audio
      id={`audio_${id}`}
      ref={ref}
      style={{
        position: 'fixed',
        top: 99999,
        left: 99999,
      }}
      hidden
      {...props}
    />,
    portalEle
  )
})

Audio.displayName = 'Audio'
