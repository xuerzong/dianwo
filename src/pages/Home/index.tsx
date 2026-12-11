import type React from 'react'
import { useState } from 'react'
import { BookOpen, GraduationCap, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/base/Button'
import { CreateSentenceDialog } from '@/components/CreateSentenceDialog'
import { useTranslate } from '@/services/i18n'
import type { Sentence } from '@/types'
import s from './index.module.less'

const HomePage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const [createOpen, setCreateOpen] = useState(false)

  const handleCreated = (sentence: Sentence, startPractice: boolean) => {
    if (startPractice) {
      navigate(`/practice/${sentence.id}`)
      return
    }
    navigate('/library')
  }

  return (
    <div className={s.Page}>
      <div className={s.Logo}>
        <GraduationCap size={46} strokeWidth={1.8} />
      </div>

      <div className={s.Actions}>
        <Button variant="primary" size="lg" onClick={() => navigate('/library')}>
          <BookOpen size={18} />
          {t('home.library')}
        </Button>
        <Button variant="secondary" size="lg" onClick={() => setCreateOpen(true)}>
          <Plus size={18} />
          {t('library.newTitle')}
        </Button>
      </div>

      <CreateSentenceDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={handleCreated}
      />
    </div>
  )
}

export default HomePage
