import { PortalContainerProvider } from '@dianwo.co/ui/components'
import { createRoot } from 'react-dom/client'
import PopupApp from './components/PopupApp'
import { BASE_CSS, getThemeTokenCss } from './theme'

const styleElement = document.createElement('style')
styleElement.textContent = `${getThemeTokenCss(':root')}\n${BASE_CSS}`
document.head.appendChild(styleElement)

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(
    <PortalContainerProvider container={null}>
      <PopupApp />
    </PortalContainerProvider>
  )
}
