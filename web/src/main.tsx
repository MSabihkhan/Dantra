import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { queryClient } from './app/query-client'
import { router } from './app/router'
import { Toaster } from './components/ui/sonner'
import './index.css'

// A new version was put online while this tab was open, so an old file is gone.
// Load the new version, but at most once a minute so a real fault cannot loop.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('dental.reloaded'))
  if (Date.now() - last < 60_000) return
  sessionStorage.setItem('dental.reloaded', String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <Suspense>
          <RouterProvider router={router} />
        </Suspense>
        <Toaster position="top-center" />
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
)
