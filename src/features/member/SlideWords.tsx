import { SlideButton } from './SlideButton'

/** The inside of a Home card whose main thing is words, laid out like the ones with a number: the words, one line, the button. */
export function SlideWords({ children, line, button }: { children: string; line?: string; button?: string }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="kit-words line-clamp-3 whitespace-pre-line break-words pb-1 text-4xl font-black leading-[1.25]">{children}</p>
        {line && <p className="kit-note text-base leading-6">{line}</p>}
      </div>
      {button && <SlideButton>{button}</SlideButton>}
    </div>
  )
}
