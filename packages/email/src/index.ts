import { createElement } from 'react'
import { render } from 'react-email'
import { OtpTemplate } from './templates/OtpTemplate'

export { OtpTemplate } from './templates/OtpTemplate'
export { default } from './templates/OtpTemplate'

export const renderOtpEmail = (code: string) => {
  return render(createElement(OtpTemplate, { code }))
}
