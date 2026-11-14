/** Base address used inside links and QR codes people open on other devices. Set VITE_APP_URL for phones or production. */
export const appUrl = (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, '')
