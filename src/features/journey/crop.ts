// Where a photo sits inside its frame. Crop, move and zoom only: the picture is never stretched or altered.

/** `zoom` 1 just covers the frame. `x` and `y` run from -1 to 1 across what is left over. */
export type View = { zoom: number; x: number; y: number }
export const CENTRED: View = { zoom: 1, x: 0, y: 0 }
/** Where a new photo starts: from its top, so a head is not cut off in a frame shorter than the photo. */
export const START: View = { zoom: 1, x: 0, y: -1 }
export const MAX_ZOOM = 3

const between = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
export const clampView = (v: View): View => ({ zoom: between(v.zoom, 1, MAX_ZOOM), x: between(v.x, -1, 1), y: between(v.y, -1, 1) })

/** The part of an iw × ih photo that fills an fw × fh frame. */
export function cropRect(iw: number, ih: number, fw: number, fh: number, view: View) {
  const v = clampView(view)
  const scale = Math.max(fw / iw, fh / ih) * v.zoom
  const sw = fw / scale
  const sh = fh / scale
  return { sx: ((iw - sw) / 2) * (1 + v.x), sy: ((ih - sh) / 2) * (1 + v.y), sw, sh }
}
