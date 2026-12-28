import { Coffee, Cookie, ForkKnife, MoonStars, type Icon } from '@phosphor-icons/react'
import type { Meal } from './nutrition-api'

/** One icon for each meal, everywhere. */
export const MEAL_ICON: Record<Meal, Icon> = { BREAKFAST: Coffee, LUNCH: ForkKnife, DINNER: MoonStars, SNACK: Cookie }
