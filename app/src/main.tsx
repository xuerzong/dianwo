import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { queryClient } from './lib/query-client'
import '@dianwo.co/ui/colors.css'
import { embedColorRgbVarsToHead, themeColors } from '@dianwo.co/constants'
import './styles/global.less'

embedColorRgbVarsToHead(themeColors)

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
)
