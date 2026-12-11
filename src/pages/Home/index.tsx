import type React from 'react'
import { BookOpen, GraduationCap, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/base/Button'
import { useTranslate } from '@/services/i18n'
import s from './index.module.less'

const HomePage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()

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
        <Button variant="secondary" size="lg" onClick={() => navigate('/sentences/new')}>
          <Plus size={18} />
          {t('library.newTitle')}
        </Button>
      </div>
    </div>
  )
}

export default HomePage
