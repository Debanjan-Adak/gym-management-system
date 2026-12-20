import { Camera } from '@phosphor-icons/react'
import { PreviewCard } from '@/components/shared/PreviewLayout'
import { RowTag } from '@/components/shared/ListCard'
import { EQUIPMENT_STATUS } from './EquipmentPage'

type Props = {
  image: string | null; name: string; status: keyof typeof EQUIPMENT_STATUS; category?: string | null; brand?: string | null; model?: string | null
  description?: string | null; isPublic: boolean; credit?: { page: string; text: string } | null
}

/** How one machine reads: photo, name and state, description, facts. Shown beside the equipment page and beside its form (live). */
export function EquipmentPreview({ image, name, status, category, brand, model, description, isPublic, credit }: Props) {
  const facts = [['Category', category], ['Brand', brand], ['Model', model], ['Public site', isPublic ? 'Shown' : 'Hidden']] as const
  return (
    <PreviewCard>
      <div className="grid aspect-[4/3] w-full place-items-center bg-secondary">
        {image ? <img src={image} alt="" className="size-full object-cover" /> : <Camera size={40} className="text-muted-foreground" aria-hidden="true" />}
      </div>
      <div className="p-4">
        {credit && <a href={credit.page} target="_blank" rel="noreferrer" className="-mt-1 mb-3 block text-xs text-muted-foreground underline-offset-2 hover:underline">{credit.text}</a>}
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 break-words text-xl font-black">{name || 'Equipment name'}</h2>
          <RowTag tone={status === 'AVAILABLE' ? 'good' : status === 'MAINTENANCE' ? 'warn' : 'neutral'}>{EQUIPMENT_STATUS[status]}</RowTag>
        </div>
        <p className="mt-2 text-base leading-relaxed">{description || <span className="text-muted-foreground">No description yet</span>}</p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-dashed pt-4 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="min-w-0 truncate text-right font-medium">{v || '–'}</dd>
            </div>
          ))}
        </dl>
      </div>
    </PreviewCard>
  )
}
