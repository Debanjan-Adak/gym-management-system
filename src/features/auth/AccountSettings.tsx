import { ShieldCheck } from '@phosphor-icons/react'
import { RowLink } from '@/components/shared/RowLink'
import { ThemeSwitch } from '@/components/shared/ThemeSwitch'
import { ChangePasswordForm } from './ChangePasswordForm'

/** The settings every role has on its account page: colour mode, then password, then the privacy policy.
 *  One component, so a new setting lands everywhere. */
export function AccountSettings({ privacy = true }: { privacy?: boolean }) {
  return (
    <div className="flex flex-col gap-8">
      <ThemeSwitch />
      <ChangePasswordForm />
      {privacy && <PrivacyLink />}
    </div>
  )
}

export const PrivacyLink = () => <RowLink to="/privacy" label="Privacy policy" Icon={ShieldCheck} />
