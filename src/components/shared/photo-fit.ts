/** The most a picture is enlarged past its own pixels before it looks soft. */
const MOST = 1.25

export function fitPhoto(width: number, height: number, roomWidth: number, roomHeight: number) {
  const k = Math.min(MOST, roomWidth / width, roomHeight / height)
  return { width: Math.round(width * k), height: Math.round(height * k) }
}
