import { useState, type ReactNode, type SyntheticEvent } from 'react'
import { Photo } from '@/components/shared/Photo'

/** Taller than this is cropped from the bottom in the feed (a poster keeps its heading); a tap shows the whole picture. A phone's upright 3:4 photo stays whole. */
const TALLEST = 3 / 4

// The stored post has no width or height. Sizes seen once are kept, so the same photo is drawn at its shape straight away.
const sizes = new Map<string, { w: number; h: number }>()

/** A post's photo in its own shape: never wider than its own pixels (no blur from blowing it up), never taller than
 *  the limit. Until it arrives a 4:3 box holds the place. The photo sits under the post's words, so settling never
 *  moves what is being read. */
export function PostPhoto({ src, zoom, alt = '', children }: { src: string; zoom?: boolean; alt?: string; children?: ReactNode }) {
  const key = src.split('?')[0] // a signed address changes on every load; the photo does not
  const [size, setSize] = useState(sizes.get(key))
  const [failed, setFailed] = useState(false)
  const measure = (e: SyntheticEvent) => {
    const { naturalWidth: w, naturalHeight: h } = e.target as HTMLImageElement
    if (!w || !h) return
    sizes.set(key, { w, h })
    setSize({ w, h })
  }
  const ratio = size ? Math.max(size.w / size.h, TALLEST) : 4 / 3
  if (failed) return <p className="text-base text-muted-foreground">The photo did not load.{children}</p>
  return (
    <div
      onLoadCapture={measure}
      onErrorCapture={() => setFailed(true)}
      className="relative overflow-hidden rounded-[var(--radius-md)] bg-secondary [--tall:min(24rem,70dvh)] lg:mx-auto lg:[--tall:min(36rem,75dvh)]"
      style={{ aspectRatio: ratio, width: size ? `min(100%, ${size.w}px, calc(var(--tall) * ${ratio}))` : `min(100%, calc(var(--tall) * ${ratio}))` }}
    >
      <Photo zoom={zoom} src={src} alt={alt} loading="lazy" className="absolute inset-0 size-full object-cover object-top" />
      {children}
    </div>
  )
}
