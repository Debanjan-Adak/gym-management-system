import { Image } from '@phosphor-icons/react'
import type { ChangeEvent, ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
import { PhotoPick } from './PostComposer'

type Input = ReactElement<{ type?: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void }>

/** The button's file input, taken from what it renders (it uses no hooks, so it can be called as a function). */
function change(files: File[], onFile: (f: File) => void) {
  const label = PhotoPick({ label: 'Add a photo', Icon: Image, onFile, iconOnly: true }) as ReactElement<{ children: Input[] }>
  const input = label.props.children.find((c) => c?.props?.type === 'file')!
  input.props.onChange({ target: { files, value: 'x' } } as unknown as ChangeEvent<HTMLInputElement>)
}

describe('the photo button on the new post bar', () => {
  it('hands the picked photo on', () => {
    const onFile = vi.fn()
    const photo = new File(['x'], 'a.png', { type: 'image/png' })
    change([photo], onFile)
    expect(onFile).toHaveBeenCalledExactlyOnceWith(photo)
  })
  it('does nothing when the picker is cancelled', () => {
    const onFile = vi.fn()
    change([], onFile)
    expect(onFile).not.toHaveBeenCalled()
  })
})
