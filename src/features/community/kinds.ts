import { Megaphone, MagnifyingGlass, Tag, UsersThree, type Icon } from '@phosphor-icons/react'
import type { Tone } from '@/components/kit'
import type { PostType } from './community-api'

/** The kinds of post, each with its own colour and a headline to start from. */
export const KINDS: { type: PostType; tone: Tone; Icon: Icon; headline: string }[] = [
  { type: 'ANNOUNCEMENT', tone: 'yellow', Icon: Megaphone, headline: 'What should people know?' },
  { type: 'OFFER', tone: 'orange', Icon: Tag, headline: 'What is the offer?' },
  { type: 'COMMUNITY', tone: 'lilac', Icon: UsersThree, headline: 'What is happening?' },
  { type: 'LOST_FOUND', tone: 'pink', Icon: MagnifyingGlass, headline: 'What was lost or found?' },
]
