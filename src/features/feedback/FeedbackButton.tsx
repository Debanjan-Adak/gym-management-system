import { ChatTeardropText } from '@phosphor-icons/react'
import { btn } from '@/components/shared/styles'
import { FeedbackSheet } from './FeedbackSheet'
import { useFeedback } from './useFeedback'

/** "Send feedback" and its window, ready for any role's menu: `<FeedbackButton />`. */
export function FeedbackButton({ className = '' }: { className?: string }) {
  const feedback = useFeedback()
  return (
    <>
      <button type="button" onClick={feedback.show} className={btn('secondary', 'cta', className)}>
        <ChatTeardropText weight="fill" aria-hidden="true" />Send feedback
      </button>
      <FeedbackSheet {...feedback.sheet} />
    </>
  )
}
