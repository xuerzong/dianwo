import { createElement } from 'react'
import { render } from 'react-email'
import { OtpTemplate } from './templates/OtpTemplate'

export { OtpTemplate } from './templates/OtpTemplate'
export { default } from './templates/OtpTemplate'

export interface RenderOtpEmailOptions {
  logoUrl?: string
}

export const renderOtpEmail = (code: string, options: RenderOtpEmailOptions = {}) => {
  return render(createElement(OtpTemplate, { code, logoUrl: options.logoUrl }))
}
