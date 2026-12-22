import { Photo } from '@/components/shared/Photo'
import { Camera } from '@phosphor-icons/react'
import { PreviewCard } from '@/components/shared/PreviewLayout'
import { RowTag } from '@/components/shared/ListCard'
import { EQUIPMENT_STATUS, type EquipmentStatus } from './equipment-status'

type Props = {
  image: string | null; name: string; status: EquipmentStatus; category?: string | null; brand?: string | null; model?: string | null
  description?: string | null; isPublic: boolean; credit?: { page: string; text: string } | null
  /** The detail page already shows the name and state in its hero; the form's live preview shows them here. */
  showTitle?: boolean
}

/** How one machine reads to the public: photo, description, facts. Shown beside the equipment page and beside its form (live). */
export function EquipmentPreview({ image, name, status, category, brand, model, description, isPublic, credit, showTitle = true }: Props) {
  const facts = [['Category', category], ['Brand', brand], ['Model', model], ['Public site', isPublic ? 'Shown' : 'Hidden']] as const
  return (
    <PreviewCard>
      {/* Without a photo the saved machine shows no empty box; the form's live preview keeps the placeholder. */}
      {(image || showTitle) && (
        <div className="grid aspect-[4/3] w-full place-items-center bg-secondary">
          {image ? <Photo src={image} alt="" className="size-full object-cover" /> : <Camera size={40} className="text-muted-foreground" aria-hidden="true" />}
        </div>
      )}
      <div className="flex flex-col gap-4 p-4">
        {credit && <a href={credit.page} target="_blank" rel="noreferrer" className="block text-sm text-muted-foreground underline-offset-2 hover:underline">{credit.text}</a>}
        {showTitle && (
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 break-words text-xl font-black">{name || 'Equipment name'}</h2>
            <RowTag tone={status === 'AVAILABLE' ? 'good' : status === 'MAINTENANCE' ? 'warn' : 'neutral'}>{EQUIPMENT_STATUS[status]}</RowTag>
          </div>
        )}
        <p className="text-base leading-relaxed">{description || <span className="text-muted-foreground">No description yet</span>}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-[var(--radius-md)] bg-[var(--surface-2)] p-3 text-sm">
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
