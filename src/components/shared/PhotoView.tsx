import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackLayer } from '@/lib/backStack'
import { fitPhoto } from './photo-fit'

/** A photo, large, in the middle of a dark blurred page. X, Escape, a tap outside and the phone's back close it.
 *  Pictures opt in with <Photo zoom> or <Avatar zoom>; `from` is the one that was tapped, which it grows out of.
 *  A native modal dialog: it sits over any window, keeps focus, and gives it back. */
export function PhotoView({ src, alt, from, onClose }: { src: string; alt?: string; from?: Element | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const picture = useRef<HTMLImageElement>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  useBackLayer(true, onClose)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    const el = picture.current
    if (!size || !el || !from || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const a = from.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    const x = a.left + a.width / 2 - (b.left + b.width / 2)
    const y = a.top + a.height / 2 - (b.top + b.height / 2)
    el.animate([{ transform: `translate(${x}px, ${y}px) scale(${a.width / b.width})`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' })
  }, [size, from])
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={alt || 'Photo'}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      // Nothing here reaches the row, card or window the photo sits in.
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); onClose() } }}
      onClick={(e) => { e.stopPropagation(); if (e.target !== picture.current) onClose() }}
      className="photo-view fixed inset-0 m-0 grid h-dvh max-h-none w-full max-w-none place-items-center border-0 bg-black/80 p-4 backdrop-blur-md"
    >
      <button type="button" aria-label="Close" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid size-12 place-items-center rounded-full bg-black/60 text-white">
        <X size={24} weight="bold" aria-hidden="true" />
      </button>
      <img
        ref={picture}
        src={src}
        alt={alt ?? ''}
        onLoad={(e) => setSize(fitPhoto(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight, innerWidth - 32, innerHeight - 160))}
        style={size ?? { visibility: 'hidden', width: 0, height: 0 }}
        className="rounded-[var(--radius-md)]"
      />
    </dialog>,
    document.body,
  )
}
