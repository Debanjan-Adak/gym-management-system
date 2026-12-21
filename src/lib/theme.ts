import { create } from 'zustand'

export type Theme = 'dark' | 'light'
const KEY = 'markr-theme'

// A saved choice wins; with none, follow the phone's light/dark setting.
const stored = (): Theme => {
  const v = localStorage.getItem(KEY)
  if (v === 'light' || v === 'dark') return v
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

/** Paints the theme on <html> (tokens.css reads data-theme) and the browser bar colour. */
function paint(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000')
}

/** Dark or bright mode, kept on this device. index.html paints the saved choice before the app loads, so nothing flashes. */
export const useTheme = create<{ theme: Theme; set: (t: Theme) => void }>((set) => ({
  theme: stored(),
  set: (theme) => {
    localStorage.setItem(KEY, theme)
    paint(theme)
    set({ theme })
  },
}))

paint(stored())
