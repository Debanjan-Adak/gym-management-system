import { ArrowsClockwise, DownloadSimple, ImageSquare, ShareNetwork, Trash } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { btn, segItem, segPill, segTrack } from '@/components/shared/styles'
import { useUnsaved, Window } from '@/components/shared/Window'
import { Spinner } from '@/components/ui/spinner'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImage } from '@/lib/image'
import { canvasPng, saveFile, shareOrDownload } from '@/lib/share'
import { usePresence } from '@/lib/usePresence'
import { canShareImage } from '@/features/member/card/useMemberCard'
import { START, clampView, cropRect, MAX_ZOOM, type View } from './crop'
import { drawJourney, type Frame, type Journey, type Which } from './draw'
import { togglePick, usualPicks, withRecord, type Figure } from './figures'
import { LIMITS, SIZES, WIDTH, type Design, type Size } from './layout'
import { useJourney } from './useJourney'

/** What the screen was opened to show: a streak that just grew, or a record just set. */
export type Moment = { hero: 'streak' } | { record: Figure }

const FORMATS: [Size, string][] = [['story', 'Story'], ['post', 'Post']]
const DESIGNS: [Design, string][] = [['stats', 'Stats'], ['photo', 'Photo'], ['compare', 'Before and now'], ['streak', 'Streak']]
const SLOTS: Record<Design, Which[]> = { stats: [], streak: [], photo: ['now'], compare: ['before', 'now'] }
const FILE = 'markr-journey.png'
/** The words that travel with the picture. */
const shareText = (gym: string) => (gym ? `My journey at ${gym}` : 'My journey')
const said = (f: Figure) => [f.value, f.unit, f.label].filter(Boolean).join(' ')

type Held = { img: ImageBitmap; view: View }

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Photos picked and then closed away would be lost: the window asks first. */
function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

/** A small real copy of one design, drawn again only when what is on it changes. */
function Thumb({ journey, size }: { journey: Journey; size: Size }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    // After the large picture, so a drag stays smooth.
    const wait = setTimeout(() => ref.current && drawJourney(ref.current, journey, size, 0.2), 80)
    return () => clearTimeout(wait)
  }, [journey, size])
  return <canvas ref={ref} aria-hidden="true" width={WIDTH / 5} height={SIZES[size].h / 5} className="mx-auto block h-24 w-auto max-w-full rounded-[var(--radius-sm)] border" />
}

function PhotoInput({ which, busy, onPick }: { which: Which; busy: boolean; onPick: (which: Which, e: ChangeEvent<HTMLInputElement>) => void }) {
  return <input type="file" accept={IMAGE_ACCEPT} data-which={which} className="sr-only" disabled={busy} onChange={(e) => onPick(which, e)} />
}
const PICK = 'kit-press cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--focus)]'

function Studio({ moment, open, onClose }: { moment?: Moment; open: boolean; onClose: () => void }) {
  const source = useJourney()
  const record = moment && 'record' in moment ? moment.record : null
  const [chosen, setDesign] = useState<Design>('stats')
  const [size, setSize] = useState<Size>('story')
  // Null until the member picks: then three good ones.
  const [picked, setPicked] = useState<string[] | null>(null)
  const [photos, setPhotos] = useState<Partial<Record<Which, Held>>>({})
  const [reading, setReading] = useState<Which | null>(null)
  const [problem, setProblem] = useState('')
  const [moved, setMoved] = useState(false)
  const [shot, setShot] = useState<{ of: unknown; blob: Blob } | null>(null)
  const [canShare] = useState(canShareImage)
  // In state, not a ref: the window puts the canvas on the page a moment after it opens.
  const [el, setEl] = useState<HTMLCanvasElement | null>(null)
  // Where the photos landed: for dragging, adding and the arrow keys.
  const [frames, setFrames] = useState<Frame[]>([])

  const all = useMemo(() => (record ? withRecord(source.figures, record) : source.figures), [source.figures, record])
  const streak = all.find((f) => f.id === 'streak') ?? null
  const designs = DESIGNS.filter(([d]) => d !== 'streak' || streak)
  const design = designs.some(([d]) => d === chosen) ? chosen : 'stats'
  const limit = LIMITS[design]
  const picks = useMemo(() => (picked ?? usualPicks(all, moment && 'hero' in moment ? moment.hero : undefined)), [picked, all, moment])
  const shown = useMemo(() => picks.flatMap((id) => all.filter((f) => f.id === id)), [picks, all])
  const on = shown.slice(0, limit)

  const journeys = useMemo(() => {
    const held = Object.fromEntries(Object.entries(photos).map(([k, p]) => [k, { img: p.img, width: p.img.width, height: p.img.height, view: p.view }]))
    const one = (d: Design): Journey => ({ design: d, icon: source.icon, name: source.name, figures: shown.slice(0, LIMITS[d]), photos: held, streak, week: source.week })
    return Object.fromEntries(DESIGNS.map(([d]) => [d, one(d)])) as Record<Design, Journey>
  }, [source.icon, source.name, source.week, shown, streak, photos])
  const picture = useMemo(() => ({ journey: journeys[design], size }), [journeys, design, size])

  // What still stands between the member and a picture to share.
  const slots = SLOTS[design]
  const missing = slots.filter((w) => !photos[w])
  const reason = missing.length === 2 ? 'Add both photos to share.'
    : missing.length ? `Add ${design === 'photo' ? 'a' : missing[0] === 'before' ? 'the before' : 'the now'} photo to share.`
    : design === 'stats' && all.length && !on.length ? 'Pick a stat to share.' : ''

  // The file is made before Share can be tapped: a phone only opens its share sheet straight from a tap.
  useEffect(() => {
    if (!el || !source.ready) return
    setFrames(drawJourney(el, picture.journey, picture.size))
    let live = true
    const wait = setTimeout(() => {
      canvasPng(el).then((blob) => live && setShot({ of: picture, blob }), () => live && setProblem('Couldn’t make the picture. Try again.'))
    }, 150)
    return () => { live = false; clearTimeout(wait) }
  }, [picture, source.ready, el])
  const made = source.ready && !reason && shot?.of === picture ? shot.blob : null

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
  const move = (which: Which, change: (v: View, held: Held) => View) => {
    setMoved(true)
    setPhotos((p) => (p[which] ? { ...p, [which]: { ...p[which], view: clampView(change(p[which].view, p[which])) } } : p))
  }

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
      dragging.current = frames.find((f) => !f.empty && p.x >= f.x && p.x <= f.x + f.w) ?? null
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
  const save = () => made && saveFile(made, FILE)
  const busy = !made && !reason
  const footer = (
    <div className="flex w-full flex-col gap-2">
      {reason && <p id="journey-reason" className="text-center text-base">{reason}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={!made} aria-describedby={reason ? 'journey-reason' : undefined} onClick={canShare ? share : save}
          className={btn('primary', 'lg', 'min-w-0 flex-1')}>
          {busy ? <Spinner /> : canShare ? <ShareNetwork weight="fill" aria-hidden="true" /> : <DownloadSimple weight="fill" aria-hidden="true" />}
          {canShare ? 'Share' : 'Save picture'}
        </button>
        {canShare && (
          <button type="button" disabled={!made} onClick={save} aria-label="Save picture" className={btn('secondary', 'icon', '!size-12')}>
            <DownloadSimple weight="fill" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )

  const draggable = frames.some((f) => !f.empty)
  const label = [source.name, ...(design === 'streak' ? (streak ? [said(streak)] : []) : on.map(said))].filter(Boolean).join(', ')
  return (
    <Window open={open} onClose={onClose} title="My journey" size="page" footer={source.broken ? undefined : footer}>
      <Dirty on={!!(photos.before || photos.now)} />
      {source.broken ? (
        <div role="alert" className="flex flex-col items-start gap-4">
          <p className="text-base font-semibold">Couldn’t load your figures.</p>
          <button type="button" onClick={source.retry} className={btn('secondary', 'lg')}>Try again</button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:gap-8">
          {/* Stays in view while the choices under it scroll. */}
          <div className="sticky -top-4 z-10 -mx-4 -mt-4 flex flex-col items-center gap-2 bg-background px-4 py-2 lg:top-0 lg:m-0 lg:p-0">
            {!source.ready && <p role="status" className="flex h-[45dvh] items-center gap-2 text-base"><Spinner />Drawing your picture…</p>}
            <div className={`relative ${source.ready ? '' : 'hidden'}`}>
              <canvas ref={setEl} width={WIDTH} height={SIZES[size].h} role="img" aria-label={`Your picture: ${label || 'day one'}`}
                onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up}
                className={`block h-auto ${draggable && !moved ? 'max-h-[38dvh]' : 'max-h-[43dvh]'} w-auto max-w-full rounded-[var(--radius-md)] border lg:max-h-[64dvh] ${draggable ? 'cursor-grab touch-none' : ''}`} />
              {/* Over the canvas: an empty frame adds its photo; a filled one is clear to the pointer and takes the arrow keys. */}
              {frames.map((f) => {
                const at = { left: `${(f.x / WIDTH) * 100}%`, top: `${(f.y / SIZES[size].h) * 100}%`, width: `${(f.w / WIDTH) * 100}%`, height: `${(f.h / SIZES[size].h) * 100}%` }
                return f.empty ? (
                  <label key={f.which} style={at} className={`absolute rounded-[var(--radius-sm)] ${PICK}`}>
                    <span className="sr-only">Add {design === 'photo' ? '' : `${f.which} `}photo on the picture</span>
                    <PhotoInput which={f.which} busy={!!reading} onPick={add} />
                  </label>
                ) : (
                  <button key={f.which} type="button" onKeyDown={(e) => nudge(f.which, e)} aria-label={`Move ${f.which} photo with the arrow keys`} style={at}
                    className="pointer-events-none absolute focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-[var(--focus)]" />
                )
              })}
            </div>
            {draggable && !moved && <p className="text-base text-muted-foreground">Drag or pinch the photo to fit.</p>}
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-2">
              <h3 className="text-base font-bold">Design</h3>
              <div role="radiogroup" aria-label="Design" className="grid grid-cols-4 items-start gap-2">
                {designs.map(([d, words]) => (
                  <button key={d} type="button" role="radio" aria-checked={design === d} onClick={() => setDesign(d)} className="flex min-w-0 flex-col items-center gap-1 !bg-transparent">
                    <span className={`block w-full rounded-[var(--radius-md)] border-2 p-1 ${design === d ? 'border-accent' : 'border-transparent'}`}>
                      {source.ready && <Thumb journey={journeys[d]} size={size} />}
                    </span>
                    <span className={`text-base leading-5 ${design === d ? 'font-bold' : 'text-muted-foreground'}`}>{words}</span>
                  </button>
                ))}
              </div>
            </section>
            {slots.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="text-base font-bold">{slots.length > 1 ? 'Photos' : 'Photo'}</h3>
                <div className="grid grid-cols-2 gap-2">
                  {slots.map((which) => {
                    const p = photos[which]
                    const name = slots.length > 1 ? (which === 'before' ? 'Before' : 'Now') : 'Photo'
                    return p ? (
                      <div key={which} className="flex min-w-0 flex-col gap-2 rounded-[var(--radius-md)] bg-secondary p-2">
                        <PhotoThumb img={p.img} name={name} />
                        <div className="flex items-center justify-between gap-2">
                          <label className={btn('quiet', 'icon', PICK)}>
                            {reading === which ? <Spinner /> : <ArrowsClockwise weight="bold" aria-hidden="true" />}
                            <span className="sr-only">Change {name.toLowerCase()}</span>
                            <PhotoInput which={which} busy={!!reading} onPick={add} />
                          </label>
                          {slots.length > 1 && <span className="text-base font-bold">{name}</span>}
                          <button type="button" onClick={() => remove(which)} aria-label={`Remove ${name.toLowerCase()}`} className={btn('quiet', 'icon')}><Trash weight="fill" aria-hidden="true" /></button>
                        </div>
                        <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={p.view.zoom} aria-label={`Zoom ${name.toLowerCase()}`}
                          onChange={(e) => move(which, (v) => ({ ...v, zoom: Number(e.target.value) }))} className="h-11 w-full min-w-0 accent-[var(--accent)]" />
                      </div>
                    ) : (
                      <label key={which} className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] bg-secondary p-2 text-base font-bold ${PICK}`}>
                        {reading === which ? <Spinner /> : <ImageSquare size={24} weight="fill" aria-hidden="true" />}
                        {slots.length > 1 ? `Add ${which}` : 'Add photo'}
                        <PhotoInput which={which} busy={!!reading} onPick={add} />
                      </label>
                    )
                  })}
                </div>
                <p className="text-base text-muted-foreground">Photos stay on your phone.</p>
              </section>
            )}
            {problem && <p role="alert" className="text-base text-[var(--danger)]">{problem}</p>}
            {limit > 0 && all.length > 0 && (
              <section className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-bold">Stats</h3>
                  <p aria-live="polite" className="text-base text-muted-foreground">
                    {on.length} of {Math.min(limit, all.length)}{on.length >= limit && all.length > limit ? '. Take one off to add another.' : ''}
                  </p>
                </div>
                <div role="group" aria-label="Stats" className="flex flex-wrap gap-2">
                  {all.map((f) => {
                    const i = on.findIndex((o) => o.id === f.id)
                    return (
                      <button key={f.id} type="button" aria-pressed={i >= 0} disabled={i < 0 && on.length >= limit}
                        onClick={() => setPicked(togglePick(on.map((o) => o.id), f.id, limit))}
                        className={btn(i >= 0 ? 'primary' : 'secondary', 'sm', '!shrink !whitespace-normal text-left')}>
                        {said(f)}
                      </button>
                    )
                  })}
                </div>
              </section>
            )}
            <div role="radiogroup" aria-label="Size" className={segTrack}>
              {FORMATS.map(([v, words]) => (
                <button key={v} type="button" role="radio" aria-checked={size === v} onClick={() => setSize(v)}
                  className={`${segItem(size === v)} ${size === v ? segPill : ''}`}>{words}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </Window>
  )
}

/** The added photo itself, small. Drawn here so nothing is turned into an address. */
function PhotoThumb({ img, name }: { img: ImageBitmap; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = cropRect(img.width, img.height, 320, 320, START)
    ref.current?.getContext('2d')?.drawImage(img, c.sx, c.sy, c.sw, c.sh, 0, 0, 320, 320)
  }, [img])
  return <canvas ref={ref} width={320} height={320} role="img" aria-label={name} className="block aspect-square h-auto w-full rounded-[var(--radius-sm)]" />
}

/** The picture screen: from Progress, Profile, a new streak day and a new record. Mounted only while open. */
export function JourneySheet({ open, onClose, moment }: { open: boolean; onClose: () => void; moment?: Moment }) {
  // Kept while it slides out, then dropped, so the photos are freed and the next one starts fresh.
  const { mounted } = usePresence(open, '--dur-sheet-out')
  return mounted ? <Studio open={open} onClose={onClose} moment={moment} /> : null
}
