import { PortalContainerProvider, ZIndexProvider } from '@dianwo.co/ui/components'
import { createRoot } from 'react-dom/client'
import SelectionApp from './components/SelectionApp'
import { BASE_CSS, getThemeTokenCss } from './theme'

const cssText = (globalThis as { __DIANWO_CONTENT_CSS__?: string }).__DIANWO_CONTENT_CSS__ ?? ''

const host = document.createElement('div')
host.id = 'dianwo-extension-host'
host.style.cssText =
  'all: initial; position: fixed; inset: 0; z-index: 2147482000; pointer-events: none;'
document.documentElement.appendChild(host)

const shadow = host.attachShadow({ mode: 'open' })

const shadowStyle = document.createElement('style')
shadowStyle.textContent = `${getThemeTokenCss(':host')}\n${BASE_CSS}\n${cssText}`
shadow.appendChild(shadowStyle)

/**
 * UI components such as Select render their dialog in a portal under document.body.
 * Inject the same tokens and component styles into the document so portaled dialogs
 * stay styled consistently with the shadow DOM panel.
 */
const PORTAL_STYLE_ID = 'dianwo-extension-portal-style'
const PORTAL_BASE_CSS = `
[role='dialog'][class*='_Dialog_'],
[role='dialog'][class*='_MobilePage_'] {
  box-sizing: border-box;
  color: var(--text);
  font-family: var(--font-app);
  line-height: 1.5;
}
[role='dialog'][class*='_Dialog_'] *,
[role='dialog'][class*='_MobilePage_'] * {
  box-sizing: border-box;
}
[role='dialog'][class*='_Dialog_'] button,
[role='dialog'][class*='_MobilePage_'] button {
  font: inherit;
  color: inherit;
  border: none;
  cursor: pointer;
}
[role='dialog'][class*='_Dialog_'] input,
[role='dialog'][class*='_MobilePage_'] input {
  font: inherit;
  color: inherit;
}
`
document.getElementById(PORTAL_STYLE_ID)?.remove()
const portalStyle = document.createElement('style')
portalStyle.id = PORTAL_STYLE_ID
portalStyle.textContent = `${getThemeTokenCss(':root')}\n${PORTAL_BASE_CSS}\n${cssText}`
document.head.appendChild(portalStyle)

const mount = document.createElement('div')
shadow.appendChild(mount)

let dialogZIndex = 2147483000
const nextDialogZIndex = (): number => {
  dialogZIndex += 1
  return dialogZIndex
}

createRoot(mount).render(
  <PortalContainerProvider container={null}>
    <ZIndexProvider value={nextDialogZIndex}>
      <SelectionApp host={host} />
    </ZIndexProvider>
  </PortalContainerProvider>
)
