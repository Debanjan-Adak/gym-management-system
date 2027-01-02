/** A finger-first device: putting the cursor in a field there opens the keyboard over the page. */
export const touchFirst = () => matchMedia('(pointer: coarse)').matches

/** Puts the cursor in a field the app opened, with a mouse and keyboard only. On a phone the keyboard waits for a tap on the field. */
export const focusField = (el: HTMLElement | null | undefined) => { if (!touchFirst()) el?.focus({ preventScroll: true }) }
