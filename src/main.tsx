import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { queryClient } from './lib/query-client'
import { toast } from './lib/toast'
import { installHoverGrid } from './lib/hover-grid'

installHoverGrid()
// A new deploy waits until the person taps Refresh, so a half-filled form is never wiped.
const updateSW = registerSW({
  onNeedRefresh() {
    toast({ tone: 'info', title: 'Update ready', body: 'Tap Refresh to load the new version.', action: { label: 'Refresh', run: () => void updateSW(true) }, sticky: true })
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
