import { DownloadSimple, ImageSquare, ShareNetwork, X } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent, type KeyboardEvent } from 'react'
import { SelectField } from '@/components/shared/Field'
import { btn, segItem, segPill, segTrack } from '@/components/shared/styles'
import { useUnsaved, Window } from '@/components/shared/Window'
import { Spinner } from '@/components/ui/spinner'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImage } from '@/lib/image'
import { canvasPng, saveFile, shareOrDownload } from '@/lib/share'
import { usePresence } from '@/lib/usePresence'
import { canShareImage } from '@/features/member/card/useMemberCard'
import { START, clampView, cropRect, MAX_ZOOM, type View } from './crop'
import { drawJourney, SIZES, WIDTH, type Design, type Frame, type Journey, type Size, type Which } from './draw'
import { FIGURE_NAMES, type Figure, type FigureKey } from './figures'
import { useJourney } from './useJourney'

/** What the screen was opened to show: a streak that just grew, or a record just set. */
export type Moment = { hero: 'streak' } | { record: Figure }

const DESIGNS: [Design, string][] = [['pair', 'Side by side'], ['number', 'Big number'], ['under', 'List']]
const FORMATS: [Size, string][] = [['story', 'Story'], ['post', 'Post']]
const WHICH: [Which, string][] = [['before', 'Before'], ['now', 'Now']]
const FILE = 'markr-journey.png'
/** The words that travel with the picture. */
const shareText = (gym: string) => (gym ? `My journey at ${gym}` : 'My journey')

type Held = { img: ImageBitmap; view: View }

function Tabs<T extends string>({ label, list, value, onChange }: { label: string; list: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className={segTrack}>
      {list.map(([v, words]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`${segItem(value === v)} !px-3 ${value === v ? segPill : ''}`}>{words}</button>
      ))}
    </div>
  )
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Photos picked and then closed away would be lost: the window asks first. */
function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

function Studio({ moment, open, onClose }: { moment?: Moment; open: boolean; onClose: () => void }) {
  const source = useJourney()
  const record = moment && 'record' in moment ? moment.record : null
  const [design, setDesign] = useState<Design>(moment ? 'number' : 'pair')
  const [size, setSize] = useState<Size>('story')
  // Body figures are off until the member turns them on.
  const [off, setOff] = useState<FigureKey[]>(['weight'])
  const [pick, setPick] = useState<FigureKey>(moment ? ('record' in moment ? 'lift' : moment.hero) : 'streak')
  const [photos, setPhotos] = useState<Partial<Record<Which, Held>>>({})
  const [reading, setReading] = useState<Which | null>(null)
  const [problem, setProblem] = useState('')
  const [shot, setShot] = useState<{ of: unknown; blob: Blob } | null>(null)
  const [canShare] = useState(canShareImage)
  // In state, not a ref: the window puts the canvas on the page a moment after it opens.
  const [el, setEl] = useState<HTMLCanvasElement | null>(null)
  // Where the photos landed: for dragging, and for the focus targets the arrow keys work on.
  const [frames, setFrames] = useState<Frame[]>([])

  const all = useMemo(() => (record ? [...source.figures.filter((f) => f.key !== 'lift'), record] : source.figures), [source.figures, record])
  const shown = useMemo(() => all.filter((f) => !off.includes(f.key)), [all, off])
  const hero = shown.find((f) => f.key === pick)?.key ?? shown[0]?.key ?? null

  const picture = useMemo(() => {
    const journey: Journey = {
      name: source.name, gym: source.gym, logo: source.logo, figures: shown, hero, record: !!record && hero === 'lift',
      photos: Object.fromEntries(Object.entries(photos).map(([k, p]) => [k, { img: p.img, width: p.img.width, height: p.img.height, view: p.view }])),
    }
    return { journey, design, size }
  }, [source.name, source.gym, source.logo, shown, hero, record, photos, design, size])

  // The file is made before Share can be tapped: a phone only opens its share sheet straight from a tap.
  useEffect(() => {
    if (!el || !source.ready) return
    setFrames(drawJourney(el, picture.journey, picture.design, picture.size))
    let live = true
    const wait = setTimeout(() => {
      canvasPng(el).then((blob) => live && setShot({ of: picture, blob }), () => live && setProblem('Couldn’t make the picture. Try again.'))
    }, 150)
    return () => { live = false; clearTimeout(wait) }
  }, [picture, source.ready, el])
  const made = source.ready && shot?.of === picture ? shot.blob : null

  // Photos live in memory on this phone only: nothing is uploaded, stored or logged, and they are freed with the window.
  const held = useRef(photos)
  held.current = photos
  useEffect(() => () => Object.values(held.current).forEach((p) => p.img.close()), [])

  const add = async (which: Which, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setReading(which)
    setProblem('')
    try {
      // Turned upright and shrunk here, in the browser.
      const img = await createImageBitmap(await prepareImage(file, { maxSide: 2000, maxBytes: 8 * 1024 * 1024, quality: 0.92 }))
      setPhotos((p) => { p[which]?.img.close(); return { ...p, [which]: { img, view: START } } })
    } catch (err) {
      setProblem(imageErrorMessage(err))
    } finally {
      setReading(null)
    }
  }
  const remove = (which: Which) => setPhotos(({ [which]: gone, ...rest }) => { gone?.img.close(); return rest })
  const move = (which: Which, change: (v: View, held: Held) => View) =>
    setPhotos((p) => (p[which] ? { ...p, [which]: { ...p[which], view: clampView(change(p[which].view, p[which])) } } : p))

  // One finger moves the photo under it, two pinch it.
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const dragging = useRef<Frame | null>(null)
  const at = (e: PointerEvent) => {
    const box = el!.getBoundingClientRect()
    const k = WIDTH / box.width
    return { x: (e.clientX - box.left) * k, y: (e.clientY - box.top) * k }
  }
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = at(e)
    if (!fingers.current.size) {
      dragging.current = [...frames].reverse().find((f) => (f.circle
        ? Math.hypot(p.x - f.x - f.w / 2, p.y - f.y - f.h / 2) <= f.w / 2
        : p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h)) ?? null
    }
    if (!dragging.current) return
    fingers.current.set(e.pointerId, p)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const drag = (e: PointerEvent) => {
    const f = dragging.current
    const from = fingers.current.get(e.pointerId)
    if (!f || !from) return
    const to = at(e)
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1]
    fingers.current.set(e.pointerId, to)
    if (other) {
      const k = Math.hypot(to.x - other.x, to.y - other.y) / (Math.hypot(from.x - other.x, from.y - other.y) || 1)
      move(f.which, (v) => ({ ...v, zoom: v.zoom * k }))
    } else {
      move(f.which, (v, p) => {
        const c = cropRect(p.img.width, p.img.height, f.w, f.h, v)
        // What is left over beside the frame, in picture pixels; x runs -1 to 1 across it.
        const overX = (p.img.width - c.sw) * (f.w / c.sw)
        const overY = (p.img.height - c.sh) * (f.h / c.sh)
        return { ...v, x: overX > 1 ? v.x - (2 * (to.x - from.x)) / overX : v.x, y: overY > 1 ? v.y - (2 * (to.y - from.y)) / overY : v.y }
      })
    }
  }
  const up = (e: PointerEvent) => { fingers.current.delete(e.pointerId); if (!fingers.current.size) dragging.current = null }

  // The arrows push the photo the way they point, as a finger would.
  const nudge = (which: Which, e: KeyboardEvent) => {
    const to = ARROWS[e.key]
    if (!to) return
    e.preventDefault()
    move(which, (v) => ({ ...v, x: v.x - to[0] * 0.1, y: v.y - to[1] * 0.1 }))
  }

  const share = () => {
    if (made) void shareOrDownload(made, FILE, { title: 'My journey', text: shareText(source.gym) }).catch(() => setProblem('Couldn’t share. Save the picture instead.'))
  }
  const hasPhoto = !!(photos.before || photos.now)

  const footer = (
    <>
      <button type="button" disabled={!made} onClick={() => made && saveFile(made, FILE)} className={btn(canShare ? 'secondary' : 'primary', 'cta')}>
        <DownloadSimple aria-hidden="true" />Save picture
      </button>
      {canShare && (
        <button type="button" disabled={!made} onClick={share} className={btn('primary', 'cta')}>
          {made ? <ShareNetwork weight="fill" aria-hidden="true" /> : <Spinner />}Share
        </button>
      )}
    </>
  )

  return (
    <Window open={open} onClose={onClose} title="My journey" size="page" footer={source.broken ? undefined : footer}>
      <Dirty on={hasPhoto} />
      {source.broken ? (
        <div role="alert" className="flex flex-col items-start gap-4">
          <p className="text-base font-semibold">Couldn’t load your figures.</p>
          <button type="button" onClick={source.retry} className={btn('secondary', 'lg')}>Try again</button>
        </div>
      ) : (
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
          {/* On a phone it stays in view while a photo is being placed. */}
          <div className={`flex justify-center lg:sticky lg:top-0 ${hasPhoto ? 'max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:bg-background max-lg:py-2 max-lg:[&_canvas]:max-h-[40dvh]' : ''}`}>
            {!source.ready && <p role="status" className="flex items-center gap-2 py-16 text-base"><Spinner />Drawing your picture…</p>}
            <div className={`relative min-w-0 ${source.ready ? '' : 'hidden'}`}>
              <canvas ref={setEl} width={WIDTH} height={SIZES[size].h} role="img"
                aria-label={`Your picture: ${[source.gym, source.name, ...shown.map((f) => `${f.value} ${f.unit} ${f.label}`)].filter(Boolean).join(', ')}`}
                onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up}
                className={`block h-auto max-h-[52dvh] w-auto max-w-full rounded-[var(--radius-md)] border lg:max-h-[62dvh] ${hasPhoto ? 'cursor-grab touch-none' : ''}`} />
              {/* Over the canvas and clear to the pointer: one stop per photo for the keyboard. */}
              {frames.map((f) => photos[f.which] && (
                <button key={f.which} type="button" onKeyDown={(e) => nudge(f.which, e)} aria-label={`Move ${f.which} photo with the arrow keys`}
                  style={{ left: `${(f.x / WIDTH) * 100}%`, top: `${(f.y / SIZES[size].h) * 100}%`, width: `${(f.w / WIDTH) * 100}%`, height: `${(f.h / SIZES[size].h) * 100}%` }}
                  className={`pointer-events-none absolute focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-[var(--focus)] ${f.circle ? 'rounded-full' : ''}`} />
              ))}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <Tabs label="Design" list={DESIGNS} value={design} onChange={setDesign} />
            <div className="flex flex-col gap-2">
              {WHICH.map(([which, words]) => {
                const p = photos[which]
                return p ? (
                  <div key={which} className="flex min-h-12 items-center gap-3">
                    <label className="flex min-w-0 flex-1 items-center gap-3 text-base font-semibold">
                      <span className="w-16 shrink-0">{words}</span>
                      <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={p.view.zoom} aria-label={`Zoom ${words.toLowerCase()} photo`}
                        onChange={(e) => move(which, (v) => ({ ...v, zoom: Number(e.target.value) }))} className="h-11 min-w-0 flex-1 accent-[var(--accent)]" />
                    </label>
                    <button type="button" onClick={() => remove(which)} aria-label={`Remove ${words.toLowerCase()} photo`} className={btn('quiet', 'icon')}><X weight="bold" aria-hidden="true" /></button>
                  </div>
                ) : (
                  <label key={which} className={btn('secondary', 'lg', 'kit-press cursor-pointer focus-within:outline-2 focus-within:outline-[var(--focus)]')}>
                    {reading === which ? <Spinner /> : <ImageSquare weight="fill" aria-hidden="true" />}
                    Add {words.toLowerCase()} photo
                    <input type="file" accept={IMAGE_ACCEPT} className="sr-only" disabled={!!reading} onChange={(e) => void add(which, e)} />
                  </label>
                )
              })}
              <p className="text-base text-muted-foreground">Photos stay on your phone. Nothing is uploaded.</p>
              {problem && <p role="alert" className="text-base text-[var(--danger)]">{problem}</p>}
            </div>
            {all.length > 0 && (
              <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
                {all.map((f) => (
                  <button key={f.key} type="button" aria-pressed={!off.includes(f.key)} onClick={() => setOff((o) => (o.includes(f.key) ? o.filter((k) => k !== f.key) : [...o, f.key]))}
                    className={btn('secondary', 'sm', 'aria-pressed:bg-foreground aria-pressed:text-background')}>{FIGURE_NAMES[f.key]}</button>
                ))}
              </div>
            )}
            {design === 'number' && shown.length > 1 && (
              <SelectField label="Big number" value={hero ?? ''} onChange={(e) => setPick(e.target.value as FigureKey)}>
                {shown.map((f) => <option key={f.key} value={f.key}>{FIGURE_NAMES[f.key]}</option>)}
              </SelectField>
            )}
            <Tabs label="Size" list={FORMATS} value={size} onChange={setSize} />
          </div>
        </div>
      )}
    </Window>
  )
}

/** The picture screen: from Progress, Profile, a new streak day and a new record. Mounted only while open. */
export function JourneySheet({ open, onClose, moment }: { open: boolean; onClose: () => void; moment?: Moment }) {
  // Kept while it slides out, then dropped, so the photos are freed and the next one starts fresh.
  const { mounted } = usePresence(open, '--dur-sheet-out')
  return mounted ? <Studio open={open} onClose={onClose} moment={moment} /> : null
}
