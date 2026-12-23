import { Key, ShieldCheck } from '@phosphor-icons/react'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { Row } from '@/components/kit'
import { RowLink } from '@/components/shared/RowLink'
import { Sheet } from '@/components/shared/Sheet'
import { ThemeSwitch } from '@/components/shared/ThemeSwitch'
import { ChangePasswordForm } from './ChangePasswordForm'

/** The settings every role has on its account page: colour mode, then password, then the privacy policy.
 *  One component, so a new setting lands everywhere. */
export function AccountSettings({ privacy = true, across }: { privacy?: boolean; /** Side by side on a PC, for a page that has the full width. */ across?: boolean }) {
  const [changing, setChanging] = useState(false)
  return (
    <div className={`flex flex-col gap-8 ${across ? 'lg:grid lg:grid-cols-3 lg:items-end lg:gap-4' : ''}`}>
      <ThemeSwitch />
      <ul><Row icon={Key} title="Change password" onClick={() => setChanging(true)} /></ul>
      <Sheet open={changing} onClose={() => setChanging(false)} title="Change password">
        {changing && <ChangePasswordForm onDone={() => setChanging(false)} />}
      </Sheet>
      {privacy && <PrivacyLink />}
    </div>
  )
}

/** Opens the policy inside the signed-in area (/owner/privacy, /trainer/privacy…), so the tabs stay and nobody
 *  lands on the public site with its Log in button. */
export function PrivacyLink() {
  const area = useLocation().pathname.split('/')[1]
  return <RowLink to={area ? `/${area}/privacy` : '/privacy'} label="Privacy policy" Icon={ShieldCheck} />
}
