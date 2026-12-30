'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Drawer } from 'vaul'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@dianwo.co/ui'
import type { AppContentResponseData, AppWordCollocation, AppWordExample } from '@/lib/schemas/app'
import { CONTENT_KIND_LABELS } from '@/lib/utils/display'
import styles from './index.module.less'

interface ContentDetailDialogProps {
  content: AppContentResponseData | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

const MOBILE_MEDIA_QUERY = '(max-width: 760px)'

const KIND_LABELS = CONTENT_KIND_LABELS

const UPOS_LABELS: Record<string, string> = {
  noun: '名词(n.)',
  n: '名词(n.)',
  'n.': '名词(n.)',
  verb: '动词(v.)',
  v: '动词(v.)',
  'v.': '动词(v.)',
  adjective: '形容词(adj.)',
  adj: '形容词(adj.)',
  'adj.': '形容词(adj.)',
  adverb: '副词(adv.)',
  adv: '副词(adv.)',
  'adv.': '副词(adv.)',
  pronoun: '代词(pron.)',
  pron: '代词(pron.)',
  'pron.': '代词(pron.)',
  preposition: '介词(prep.)',
  prep: '介词(prep.)',
  'prep.': '介词(prep.)',
  conjunction: '连词(conj.)',
  conj: '连词(conj.)',
  'conj.': '连词(conj.)',
  interjection: '感叹词(int.)',
  int: '感叹词(int.)',
  'int.': '感叹词(int.)',
  numeral: '数词(num.)',
  num: '数词(num.)',
  'num.': '数词(num.)',
  article: '冠词(art.)',
  art: '冠词(art.)',
  'art.': '冠词(art.)',
  determiner: '限定词(det.)',
  det: '限定词(det.)',
  'det.': '限定词(det.)',
  auxiliary: '助动词(aux.)',
  aux: '助动词(aux.)',
  'aux.': '助动词(aux.)',
  'auxiliary verb': '助动词(aux.)',
  'modal verb': '情态动词(modal v.)',
  particle: '小品词(part.)',
  part: '小品词(part.)',
  'part.': '小品词(part.)',
}

const UNIT_KIND_LABELS: Record<string, string> = {
  chunk: '片段',
  cumulative: '连读',
  full: '整句',
}

const formatUpos = (value: string): string => {
  const trimmed = value.trim()
  if (!trimmed) {
    return ''
  }
  return UPOS_LABELS[trimmed.toLowerCase()] ?? trimmed
}

const getCollocationExamples = (collocation: AppWordCollocation): AppWordExample[] => {
  if (collocation.examples?.length > 0) {
    return collocation.examples
  }
  if (collocation.example) {
    return [
      {
        sentence: collocation.example,
        translation: collocation.example_translation,
      },
    ]
  }
  return []
}

const useIsMobile = (): boolean => {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const media = window.matchMedia(MOBILE_MEDIA_QUERY)
    const update = () => {
      setIsMobile(media.matches)
    }
    update()
    media.addEventListener('change', update)
    return () => {
      media.removeEventListener('change', update)
    }
  }, [])

  return isMobile
}

const ContentDetailBody: React.FC<{ content: AppContentResponseData }> = ({ content }) => {
  const [senseIndex, setSenseIndex] = useState(0)

  useEffect(() => {
    setSenseIndex(0)
  }, [content.id])

  const meta = content.meta
  const senses = meta.senses ?? []
  const inflections = meta.inflections ?? []
  const collocations = meta.collocations ?? []
  const examples = meta.examples ?? []
  const chunks = meta.chunks ?? []
  const units = meta.units ?? []
  const collections = (content.collections ?? []).filter((collection, index, items) => {
    const name = collection.name.trim().toLowerCase()
    return items.findIndex((item) => item.name.trim().toLowerCase() === name) === index
  })
  const activeSenseIndex = Math.min(senseIndex, Math.max(senses.length - 1, 0))
  const activeSense = senses[activeSenseIndex] ?? null

  const renderExamples = (items: AppWordExample[]) => {
    if (items.length === 0) {
      return null
    }
    return (
      <ul className={styles.Examples}>
        {items.map((example, index) => {
          return (
            <li key={`${example.sentence}-${index}`} className={styles.ExampleItem}>
              <p className={styles.ExampleSentence}>{example.sentence}</p>
              {example.translation && (
                <p className={styles.ExampleTranslation}>{example.translation}</p>
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  const renderCollocations = () => {
    if (collocations.length === 0) {
      return null
    }
    return (
      <section className={styles.Section}>
        <h3 className={styles.SectionTitle}>常用搭配</h3>
        <div className={styles.PhraseList}>
          {collocations.map((collocation, index) => {
            return (
              <article key={`${collocation.phrase}-${index}`} className={styles.PhraseCard}>
                <strong className={styles.PhraseText}>{collocation.phrase}</strong>
                {collocation.meaning && (
                  <p className={styles.PhraseTranslation}>{collocation.meaning}</p>
                )}
                {renderExamples(getCollocationExamples(collocation))}
              </article>
            )
          })}
        </div>
      </section>
    )
  }

  const renderWordSenses = () => {
    if (senses.length === 0) {
      return null
    }
    return (
      <section className={styles.Section}>
        <h3 className={styles.SectionTitle}>释义</h3>
        <div className={styles.SenseTabs} role="tablist" aria-label="词性释义">
          {senses.map((sense, index) => {
            return (
              <button
                key={`${sense.upos}-${index}`}
                type="button"
                role="tab"
                aria-selected={index === activeSenseIndex}
                className={styles.SenseTab}
                onClick={() => {
                  setSenseIndex(index)
                }}
              >
                {formatUpos(sense.upos)}
              </button>
            )
          })}
        </div>
        {activeSense && (
          <div className={styles.SensePanel} role="tabpanel">
            <p className={styles.MeaningText}>{activeSense.translation}</p>
            {(activeSense.phrases ?? []).length > 0 && (
              <div className={styles.PhraseList}>
                {(activeSense.phrases ?? []).map((phrase, index) => {
                  return (
                    <article key={`${phrase.phrase}-${index}`} className={styles.PhraseCard}>
                      <strong className={styles.PhraseText}>{phrase.phrase}</strong>
                      <p className={styles.PhraseTranslation}>{phrase.translation}</p>
                      {renderExamples(phrase.examples ?? [])}
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </section>
    )
  }

  const renderLexical = () => {
    return (
      <>
        {content.kind === 'word' ? (
          <>
            {senses.length > 0 ? (
              renderWordSenses()
            ) : (
              <section className={styles.Section}>
                <h3 className={styles.SectionTitle}>释义</h3>
                <p className={styles.MeaningText}>{content.translation || '暂无释义'}</p>
              </section>
            )}
            {senses.length === 0 ? renderCollocations() : null}
            {inflections.length > 0 && (
              <section className={styles.Section}>
                <h3 className={styles.SectionTitle}>词形变化</h3>
                <div className={styles.Inflections}>
                  {inflections.map((inflection, index) => {
                    return (
                      <span
                        key={`${inflection.label}-${inflection.form}-${index}`}
                        className={styles.Inflection}
                      >
                        <span>{inflection.label}</span>
                        <strong>{inflection.form}</strong>
                      </span>
                    )
                  })}
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            <section className={styles.Section}>
              <h3 className={styles.SectionTitle}>释义</h3>
              <p className={styles.MeaningText}>{content.translation || '暂无释义'}</p>
            </section>
            {examples.length > 0 && (
              <section className={styles.Section}>
                <h3 className={styles.SectionTitle}>例句</h3>
                {renderExamples(examples)}
              </section>
            )}
          </>
        )}
      </>
    )
  }

  const renderSentence = () => {
    return (
      <>
        <section className={styles.Section}>
          <h3 className={styles.SectionTitle}>翻译</h3>
          <p className={styles.MeaningText}>{content.translation || '暂无翻译'}</p>
        </section>
        {chunks.length > 0 && (
          <section className={styles.Section}>
            <h3 className={styles.SectionTitle}>分块</h3>
            <div className={styles.Chunks}>
              {chunks.map((chunk) => {
                return (
                  <article key={chunk.index} className={styles.Chunk}>
                    <div className={styles.ChunkHead}>
                      <span className={styles.ChunkRole}>{chunk.role_label}</span>
                      <p className={styles.ChunkText}>{chunk.text}</p>
                    </div>
                    {chunk.translation && (
                      <p className={styles.ChunkTranslation}>{chunk.translation}</p>
                    )}
                  </article>
                )
              })}
            </div>
          </section>
        )}
        {units.length > 0 && (
          <section className={styles.Section}>
            <h3 className={styles.SectionTitle}>练习单元</h3>
            <ol className={styles.UnitList}>
              {units.map((unit) => {
                return (
                  <li key={unit.index} className={styles.UnitItem}>
                    <span className={styles.UnitIndex}>{unit.index + 1}</span>
                    <span className={styles.UnitKind}>
                      {UNIT_KIND_LABELS[unit.kind] ?? unit.kind}
                    </span>
                    <span className={styles.UnitText}>{unit.text}</span>
                  </li>
                )
              })}
            </ol>
          </section>
        )}
      </>
    )
  }

  return (
    <div className={styles.Body}>
      {content.kind === 'sentence' ? renderSentence() : renderLexical()}
      {collections.length > 0 && (
        <section className={styles.Section}>
          <h3 className={styles.SectionTitle}>所属集合</h3>
          <div className={styles.CollectionTags}>
            {collections.map((collection) => {
              return (
                <span key={collection.id} className={styles.CollectionTag}>
                  <i
                    className={styles.CollectionDot}
                    style={{ backgroundColor: collection.color }}
                  />
                  {collection.name}
                </span>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

export const ContentDetailDialog: React.FC<ContentDetailDialogProps> = ({
  content,
  open,
  onOpenChange,
}) => {
  const isMobile = useIsMobile()

  if (!content) {
    return null
  }

  const phonetic = content.meta.phonetic
  const kindLabel = KIND_LABELS[content.kind]
  const close = () => {
    onOpenChange(false)
  }

  if (isMobile) {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
        <Drawer.Portal>
          <Drawer.Overlay className={styles.SheetOverlay} />
          <Drawer.Content className={styles.Sheet}>
            <Drawer.Handle className={styles.SheetHandle} />
            <div className={styles.SheetHeader}>
              <div className={styles.TitleGroup}>
                <span className={styles.KindBadge} data-kind={content.kind}>
                  {kindLabel}
                </span>
                <Drawer.Title className={styles.Title}>{content.text}</Drawer.Title>
                {phonetic && <span className={styles.Phonetic}>{phonetic}</span>}
              </div>
              <button
                type="button"
                className={styles.Close}
                aria-label="关闭详情"
                onClick={() => close()}
              >
                <X />
              </button>
            </div>
            <Drawer.Description className={styles.SrOnly}>
              {kindLabel}详情：{content.text}
            </Drawer.Description>
            <div className={styles.SheetBody}>
              <ContentDetailBody content={content} />
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className={styles.Modal}>
        <div className={styles.ModalHeader}>
          <div className={styles.TitleGroup}>
            <span className={styles.KindBadge} data-kind={content.kind}>
              {kindLabel}
            </span>
            <DialogTitle className={styles.Title}>{content.text}</DialogTitle>
            {phonetic && <span className={styles.Phonetic}>{phonetic}</span>}
          </div>
          <button
            type="button"
            className={styles.Close}
            aria-label="关闭详情"
            onClick={() => close()}
          >
            <X />
          </button>
        </div>
        <DialogDescription className={styles.SrOnly}>
          {kindLabel}详情：{content.text}
        </DialogDescription>
        <div className={styles.ModalBody}>
          <ContentDetailBody content={content} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
