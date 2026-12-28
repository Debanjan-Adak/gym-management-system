import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { IMAGE_ACCEPT } from '@/lib/image'

/** The phone's camera and its photo library. Call `camera` or `gallery` straight from a tap, and put `inputs` on the
 *  page: they sit in <body>, so a window on top does not switch them off. */
export function usePhotoInput(onFile: (file: File) => void) {
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const input = (ref: typeof camera, label: string, capture?: 'environment') => (
    <input ref={ref} type="file" accept={IMAGE_ACCEPT} capture={capture} aria-label={label} tabIndex={-1} className="sr-only"
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
  )
  return {
    camera: () => camera.current?.click(),
    gallery: () => gallery.current?.click(),
    inputs: createPortal(<>{input(camera, 'Camera', 'environment')}{input(gallery, 'Photo library')}</>, document.body),
  }
}
