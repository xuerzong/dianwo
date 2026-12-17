import React, { useEffect, useMemo, useRef, useState } from 'react'
import { prepareWords } from '@/utils'
import s from './index.module.less'

interface WordInputProps {
  word: string
  onSuccess?: () => void
  onFinish?: () => void
  onError?: () => void
  onWordError?: () => void
  showAnswer?: boolean
  disableKeyEvent?: boolean
}

export const WordInput: React.FC<WordInputProps> = ({
  word,
  onSuccess,
  onError,
  onWordError,
  showAnswer,
  disableKeyEvent,
}) => {
  const [activeIndex, setActiveIndex] = useState(0)
  const [submitCount, setSubmitCount] = useState(0)

  const [values, setValues] = useState<
    {
      input: string
      answer: string
      display: string
      leading: string
      trailing: string
      status: 'error' | 'pending'
    }[]
  >([])
  const valuesRef = useRef(values)

  const wordParts = useMemo(() => {
    return prepareWords(word)
  }, [word])

  const answerArr = wordParts
  const answerLen = answerArr.length

  useEffect(() => {
    const next = answerArr.map((an) => ({
      input: '',
      answer: an.target,
      display: an.display,
      leading: an.leading,
      trailing: an.trailing,
      status: 'pending' as const,
    }))
    valuesRef.current = next
    setValues(next)
  }, [answerArr])

  useEffect(() => {
    if (disableKeyEvent) {
      return
    }

    const updateValues = (next: typeof valuesRef.current) => {
      valuesRef.current = next
      setValues(next)
    }

    const event = (event: KeyboardEvent) => {
      if (document.body.dataset.modalOpen === 'true') {
        return
      }
      // console.log('key', event.key, 'code', event.code, event.ctrlKey, event.metaKey)
      if (event.code === 'Space') {
        setActiveIndex((pre) => Math.min(pre + 1, answerLen - 1))
        return
      }

      if (event.key === 'Backspace') {
        event.preventDefault()
        const current = valuesRef.current[activeIndex]
        if (current && current.input.length > 0) {
          const next = valuesRef.current.map((item, index) =>
            index === activeIndex ? { ...item, input: item.input.slice(0, -1) } : item
          )
          updateValues(next)
        } else {
          setActiveIndex((pre) => Math.max(0, pre - 1))
        }
        return
      }

      if (event.key === 'Enter') {
        setSubmitCount((pre) => pre + 1)
        const next: typeof valuesRef.current = valuesRef.current.map((item) => ({
          ...item,
          status:
            item.input.toLowerCase() === item.answer.toLowerCase()
              ? ('pending' as const)
              : ('error' as const),
        }))
        updateValues(next)

        const wordIsError = next.some((item) => item.status === 'error')
        if (wordIsError) {
          onWordError?.()
          onError?.()
          return
        }
        setTimeout(() => onSuccess?.())
        return
      }

      if (event.key === 'ArrowLeft') {
        setActiveIndex((pre) => Math.max(0, pre - 1))
        return
      }

      if (event.key === 'ArrowRight') {
        setActiveIndex((pre) => Math.min(pre + 1, answerLen - 1))
        return
      }

      if (event.ctrlKey || event.metaKey) {
        return
      }

      if (event.key.length === 1 && /^[a-zA-Z0-9'’_-]$/.test(event.key)) {
        const next = valuesRef.current.map((item, index) => {
          let nextInput = index === activeIndex ? item.input + event.key : item.input
          if (nextInput.length > item.answer.length) {
            nextInput = item.input
          }
          return {
            ...item,
            input: nextInput,
            status: 'pending' as const,
          }
        })
        updateValues(next)
      }
    }

    document.addEventListener('keydown', event)

    return () => {
      document.removeEventListener('keydown', event)
    }
  }, [activeIndex, disableKeyEvent, wordParts])

  return (
    <>
      <div className={s.WordList}>
        {values.map((v, index) => {
          return (
            <div className={s.WordItem} key={`${index}_${submitCount}`}>
              {v.leading && <span className={s.WordPunct}>{v.leading}</span>}
              <div
                className={s.Word}
                data-status={v.status}
                {...(index === activeIndex && { 'data-active': '' })}
                {...(v.answer === word && { 'data-word': '' })}
                {...(showAnswer && { 'data-show': '' })}
              >
                <span className={s.WordInput}>{v.input}</span>
                <span className={s.WordAnswer}>{v.display}</span>
              </div>
              {v.trailing && <span className={s.WordPunct}>{v.trailing}</span>}
            </div>
          )
        })}
      </div>
    </>
  )
}
