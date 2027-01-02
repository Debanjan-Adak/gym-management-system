import { createContext } from 'react'
import type { Tab } from './BottomTabs'
import type { Section } from './SectionTabs'

/** What the frame gives the page title inside it: the main tabs (they have no Back) and the row of sibling pages, which a
 *  phone shows under the title. Null outside the signed-in app. */
export const ShellContext = createContext<{ tabs: Tab[]; sections?: Section[] } | null>(null)
