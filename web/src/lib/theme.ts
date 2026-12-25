import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark' | 'device'
const KEY = 'dental.theme' // public/theme.js reads it too

declare global {
  interface Window {
    applyTheme: () => void
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener('dental-theme', onChange)
  return () => window.removeEventListener('dental-theme', onChange)
}

function savedTheme(): Theme {
  const saved = localStorage.getItem(KEY)
  return saved === 'dark' || saved === 'device' ? saved : 'light'
}

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme)
  window.applyTheme()
}

/** What the person chose on this device. */
export const useTheme = () => useSyncExternalStore(subscribe, savedTheme)
/** What is on screen now. */
export const useIsDark = () => useSyncExternalStore(subscribe, () => document.documentElement.classList.contains('dark'))
