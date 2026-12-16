import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { queryClient } from './lib/query-client'
import { installHoverGrid } from './lib/hover-grid'

installHoverGrid()
registerSW({ immediate: true }) // a new deploy takes over and reloads the page

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
