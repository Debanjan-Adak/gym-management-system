import type { ComponentProps } from 'react'

// A photo that fades in once it has arrived, over whatever its box already shows (the caller reserves the box).
const show = (el: HTMLImageElement) => { el.dataset.loaded = '' }

export function Photo({ className = '', ...props }: ComponentProps<'img'>) {
  return (
    <img
      decoding="async"
      {...props}
      // A cached picture is already complete: show it at once, with no fade.
      ref={(el) => { if (el?.complete) show(el) }}
      onLoad={(e) => show(e.currentTarget)}
      onError={(e) => show(e.currentTarget)}
      className={`photo ${className}`}
    />
  )
}
