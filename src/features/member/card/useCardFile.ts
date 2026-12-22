import { useState } from 'react'
import { canvasPng, shareOrDownload } from '@/lib/share'
import { canShareImage, type useMemberCard } from './useMemberCard'

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** Saving or sharing the member card as a PNG, drawn on its own off-screen canvas. */
export function useCardFile(card: Pick<ReturnType<typeof useMemberCard>, 'draw'>) {
  const [busy, setBusy] = useState<'download' | 'share' | null>(null)
  const [failed, setFailed] = useState(false)
  const [canShare] = useState(canShareImage)

  const send = async (how: 'download' | 'share') => {
    if (!card.draw) return
    setBusy(how)
    setFailed(false)
    try {
      const canvas = document.createElement('canvas')
      card.draw(canvas)
      const blob = await canvasPng(canvas)
      if (how === 'share') await shareOrDownload(blob, 'member-card.png', { title: 'Member card' })
      else save(blob, 'member-card.png')
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  return { download: () => send('download'), share: () => send('share'), busy, failed, canShare }
}
