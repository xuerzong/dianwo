import React from 'react'
import s from './index.module.less'

export const Keyboard: React.FC<React.PropsWithChildren> = ({ children }) => {
  if (typeof children === 'string') {
    return children.split('+').map((d, dIndex) => (
      <div key={dIndex} className={`${s.Keyboard}`}>
        {d}
      </div>
    ))
  }
  return <div className={`${s.Keyboard}`}>{children}</div>
}
