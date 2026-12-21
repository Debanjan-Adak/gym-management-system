import { Moon, Sun } from '@phosphor-icons/react'
import { useTheme, type Theme } from '@/lib/theme'
import { segItem, segTrack } from './styles'

const OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'light', label: 'Bright', Icon: Sun },
]

/** Dark or bright mode. The same control on every role's account page. */
export function ThemeSwitch() {
  const { theme, set } = useTheme()
  return (
    <section aria-labelledby="appearance">
      <h2 id="appearance" className="mb-4 text-lg font-extrabold">Appearance</h2>
      <div role="radiogroup" aria-label="Colour mode" className={`${segTrack} w-full sm:w-fit`}>
        {OPTIONS.map(({ value, label, Icon }) => {
          const on = theme === value
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set(value)}
              className={`${segItem(on)} ${on ? 'bg-accent' : ''}`}
            >
              <Icon size={20} weight={on ? 'fill' : 'regular'} aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </div>
    </section>
  )
}
