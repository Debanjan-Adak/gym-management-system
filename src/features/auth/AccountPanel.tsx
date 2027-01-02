import { ChatTeardropText, Key, ShieldCheck } from '@phosphor-icons/react'
import { Fragment, useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { Row, RowGroup } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { Window } from '@/components/shared/Window'
import { ThemeSwitch } from '@/components/shared/ThemeSwitch'
import { FeedbackSheet } from '@/features/feedback/FeedbackSheet'
import { useFeedback } from '@/features/feedback/useFeedback'
import { useMyProfile } from '@/features/member/api'
import { useAuth } from './AuthProvider'
import { ChangePasswordForm } from './ChangePasswordForm'
import { LogOutButton } from './LogOutButton'

/** The account of the owner, the desk and the trainers: who is signed in, the settings, and the way out. One column on a phone, two on a PC. */
export function AccountPanel() {
  const { session } = useAuth()
  const me = useMyProfile().data
  const area = useLocation().pathname.split('/')[1]
  const [changing, setChanging] = useState(false)
  const feedback = useFeedback()
  // The PC menu has no page of its own for feedback: its link lands here with the window open.
  const [params, setParams] = useSearchParams()
  const asked = params.has('feedback')
  useEffect(() => {
    if (!asked) return
    feedback.show()
    setParams({}, { replace: true })
  }, [asked, feedback, setParams])
  return (
    <div className="grid grid-cols-1 gap-6 lg:max-w-4xl lg:grid-cols-2 lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        <section aria-label="Signed in as" className="kit-tone-ink kit-card flex items-center gap-4 rounded-[var(--radius-lg)] p-4">
          <Avatar big zoom name={me?.full_name} path={me?.avatar_path} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-xl font-extrabold leading-6">{me?.full_name}</p>
            <p className="kit-note mt-1 text-base leading-5 [overflow-wrap:anywhere]">
              {/* A narrow phone breaks a long address after the @ before it breaks inside a word. */}
              {session?.user.email?.split('@').map((part, i) => <Fragment key={i}>{i > 0 && <>@<wbr /></>}{part}</Fragment>)}
            </p>
          </div>
        </section>
        <ThemeSwitch />
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <RowGroup title="Settings" className="lg:-mt-3">
          <Row icon={Key} title="Change password" onClick={() => setChanging(true)} />
          <Row icon={ChatTeardropText} title="Send feedback" onClick={feedback.show} />
          <Row icon={ShieldCheck} title="Privacy policy" to={`/${area}/privacy`} />
        </RowGroup>
        <LogOutButton />
      </div>
      <Window open={changing} onClose={() => setChanging(false)} title="Change password">
        {changing && <ChangePasswordForm onDone={() => setChanging(false)} />}
      </Window>
      <FeedbackSheet {...feedback.sheet} />
    </div>
  )
}
