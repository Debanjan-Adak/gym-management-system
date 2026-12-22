/** Small spinning ring shown before a pending label ("Saving…"). Sized to the text; buttons space it with their own gap, so it stays centred when it is alone; still when the user asks for reduced motion. */
export function Spinner() {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="mr-2 [:is(button,a)_&]:mr-0 inline-block size-[1em] shrink-0 align-[-0.125em] motion-safe:animate-spin">
      <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.22" />
      <path d="M10.5 6A4.5 4.5 0 0 0 6 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
