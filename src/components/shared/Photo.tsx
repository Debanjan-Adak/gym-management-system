import { useState, type ComponentProps, type SyntheticEvent } from 'react'
import { PhotoView } from './PhotoView'

// A photo that fades in once it has arrived, over whatever its box already shows (the caller reserves the box).
const show = (el: HTMLImageElement) => { el.dataset.loaded = '' }

/** `zoom`: a tap opens it large (PhotoView). Not inside a row or card whose tap opens something else. */
export function Photo({ className = '', zoom, ...props }: ComponentProps<'img'> & { zoom?: boolean }) {
  const [from, setFrom] = useState<HTMLImageElement | null>(null)
  const open = (e: SyntheticEvent<HTMLImageElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setFrom(e.currentTarget)
  }
  return (
    <>
      <img
        decoding="async"
        {...props}
        {...(zoom && {
          role: 'button',
          tabIndex: 0,
          'aria-label': props.alt ? `View ${props.alt.toLowerCase()}` : 'View photo',
          onClick: open,
          onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') open(e) },
        })}
        // A cached picture is already complete: show it at once, with no fade.
        ref={(el) => { if (el?.complete) show(el) }}
        onLoad={(e) => show(e.currentTarget)}
        onError={(e) => show(e.currentTarget)}
        className={`photo ${zoom ? 'cursor-zoom-in' : ''} ${className}`}
      />
      {from && <PhotoView src={from.currentSrc || from.src} alt={props.alt} from={from} onClose={() => setFrom(null)} />}
    </>
  )
}
