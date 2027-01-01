import { Link, useLocation } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { useGymProfile } from './api'

// Everything here must match what the app really does. What the gym has not decided (legal name, how long records are kept,
// a named contact) is left out rather than guessed. .md/PRIVACY_POLICY.md is the drafting copy with those open points.

type Section = { title: string; body: React.ReactNode }

const List = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="mt-2 flex list-disc flex-col gap-2 pl-6">
    {items.map((it, i) => <li key={i}>{it}</li>)}
  </ul>
)

const SECTIONS: Section[] = [
  {
    title: 'What this policy covers',
    body: <p>The markr. app and website, and the fingerprint reader at the gym: what is collected, why, who sees it and what you can ask for.</p>,
  },
  {
    title: 'What we collect',
    body: (
      <>
        <p>What the gym needs to run your membership.</p>
        <List items={[
          <><strong>Account details:</strong> name, email, mobile number, date of birth, gender, address and profile photo.</>,
          <><strong>Emergency contact:</strong> the name and number of the person you tell us to call. Please make sure they are happy to be listed.</>,
          <><strong>Health details:</strong> the health form you fill when you join. It asks about medical conditions, medicines, injuries, surgery, allergies, pain, doctor's clearance, sleep, stress, smoking, alcohol, diet and fitness goals.</>,
          <><strong>Body measurements:</strong> height, weight, body fat, muscle mass, blood pressure, resting pulse, tape measurements and fitness test results, entered by you or by staff.</>,
          <><strong>Workouts and food:</strong> workouts you log, personal records, and meals you log with calories and nutrients.</>,
          <><strong>Visits:</strong> when you come in and leave, from the fingerprint reader or entered by staff.</>,
          <><strong>Payments:</strong> plan, amount, date, method (for example cash or UPI), reference number and invoices. Staff record these by hand. The app takes no payments and holds no card or bank details.</>,
          <><strong>Messages and posts:</strong> chat messages between you and your trainer, comments and votes, and complaints you raise.</>,
          <><strong>Notifications:</strong> reminders and notices sent to your app inbox.</>,
          <><strong>Sign-in details:</strong> your email and a password. The password is stored in a protected form that nobody can read.</>,
          <><strong>Trainers and staff:</strong> account details, and also qualifications, certificates, shifts and pay records.</>,
        ]} />
      </>
    ),
  },
  {
    title: 'Your fingerprint',
    body: (
      <p>
        The app and its servers do not receive or store your fingerprint image or fingerprint template. The database holds a
        number that links you to your place on the reader. When you tap, the reader sends that number and the time. The reader
        is sent your name and whether your membership lets you in, so it can greet you.
      </p>
    ),
  },
  {
    title: 'How we collect it',
    body: (
      <List items={[
        'From you: when you fill the join form, edit your profile, log a workout or meal, send a message or raise a complaint.',
        'From gym staff: the front desk and trainers add or correct details, measurements, payments and attendance.',
        'From the fingerprint reader: your visit times.',
      ]} />
    ),
  },
  {
    title: 'Why we use it',
    body: (
      <>
        <List items={[
          'To create your account and run your membership, plan, renewals and dues.',
          'To record visits and show how many people are inside.',
          'To keep you safe in training. Your trainer uses your health answers to plan sensible workouts.',
          'To record payments and give you invoices.',
          'To let you chat with your trainer, comment on posts and raise complaints.',
          'To send you notices about your membership and the gym.',
          'To help with logging meals and finding exercises (see "AI features").',
          'To keep the system secure.',
        ]} />
        <p className="mt-3">We do not use your data for advertising, do not track you across other sites and do not sell it.</p>
      </>
    ),
  },
  {
    title: 'Who can see your data',
    body: (
      <>
        <List items={[
          <><strong>You</strong> see your own records.</>,
          <><strong>The owner</strong> sees all member records, including health answers. The owner can also download the chats between trainers and members, and read them.</>,
          <><strong>The front desk</strong> sees your contact details, visits, body measurements, payments and complaints. It does not see your health answers.</>,
          <><strong>Your trainer</strong> sees your health answers, visits, measurements, workouts and meals while you are their client.</>,
          <><strong>Other members</strong> see your first name and the first letter of your last name on the leaderboards, with your streak or visit count. They see your name on your comments, and your complaint if you ask to share it and the owner agrees. Of who is in the gym they see only a number.</>,
          <><strong>The public website:</strong> a trainer's page can show how clients' weight and measurements changed. You appear there only if you turn that sharing on, with your first name and the first letter of your last name.</>,
        ]} />
        <p className="mt-3">
          <strong>Photos:</strong> profile and community photos are stored at long, random web addresses that are not listed
          anywhere. They open without logging in, so anyone who is given or copies an address can see that photo.
        </p>
      </>
    ),
  },
  {
    title: 'Who else handles your data',
    body: (
      <>
        <List items={[
          <><strong>Supabase</strong> holds the database, sign-in and private files.</>,
          <><strong>Cloudflare</strong> stores photos (R2) and runs the AI model (Workers AI).</>,
          <><strong>Vercel</strong> serves this website and app.</>,
          <><strong>WhatsApp or SMS:</strong> staff sometimes message you from their own phone. Those messages follow that service's own policy.</>,
        ]} />
        <p className="mt-3">We may also have to share data with the authorities when the law requires it.</p>
      </>
    ),
  },
  {
    title: 'Outside services',
    body: (
      <>
        <p>The app runs on services the gym does not own or control: Supabase, Cloudflare, Vercel and WhatsApp.</p>
        <List items={[
          'When one of them has a fault or is down, the app or a part of it can be unavailable.',
          'Their prices and terms can change, and that can change what the app offers.',
        ]} />
        <p className="mt-3">This does not take away any right you have under the law, or any duty the gym has to look after your data.</p>
      </>
    ),
  },
  {
    title: 'AI features',
    body: (
      <>
        <List items={[
          <><strong>Food logging:</strong> when you type a meal such as "2 rotis and dal", the sentence goes to an AI model on Cloudflare Workers AI, which splits it into foods and weights. The nutrition numbers come from the gym's own food table.</>,
          <><strong>Exercise search:</strong> the exercise name you type goes to the same kind of model to suggest exercises.</>,
          <><strong>Owner assistant:</strong> the owner can ask questions about the gym. The question, and up to four earlier questions from the same open chat, go to the AI model on Cloudflare. The records looked up, which can include names, plans, dates, payments, visits, complaints and staff pay, go to the model to write a short reply. Phone numbers and emails held in the records are removed first. Health answers are never sent.</>,
        ]} />
        <p className="mt-3">Health answers are not sent to the AI. The app notes that a request was made, not the words of it.</p>
      </>
    ),
  },
  {
    title: 'How long we keep it',
    body: (
      <>
        <List items={[
          'Chat messages: deleted every week. Messages older than the start of the previous week are removed. Copies the owner has downloaded are not part of this.',
          'Community post photos: taken off the post after a year. The stored file is not yet deleted.',
          'Account, health, body, workout, food, attendance and payment records: kept until the gym deletes them. There is no automatic deletion.',
        ]} />
        <p className="mt-3">When staff remove a member, the account is locked and the record is kept in an archive.</p>
      </>
    ),
  },
  {
    title: 'What you can ask for',
    body: (
      <>
        <List items={[
          'A copy or summary of the data the gym holds about you.',
          'A correction. You can change much of it yourself in your profile.',
          'Deletion of your data.',
          'That the gym stops using your data. It may then be unable to keep your membership.',
        ]} />
        <p className="mt-3">Ask at the front desk. Staff do this by hand and may first check that it is really you.</p>
      </>
    ),
  },
  {
    title: 'Keeping your data safe',
    body: (
      <List items={[
        'Data travels over encrypted connections (HTTPS).',
        'Passwords are stored in protected form. Secret keys never reach your phone or browser.',
        'The database itself checks who may read each kind of record.',
        'Many staff actions are recorded in a log.',
        'No system is perfectly safe.',
      ]} />
    ),
  },
  {
    title: 'Cookies and storage',
    body: (
      <>
        <p>No advertising or analytics cookies and no tracking tools. The app keeps on your device only what it needs:</p>
        <List items={[
          'Your sign-in, so you stay logged in.',
          'Small settings, such as your light or dark choice.',
          'What you have typed in a form and your place in the app, until you close the tab or log out. Health answers on the join form are not kept.',
          'Your recent records, so the app opens without internet. They are removed after seven days or when you log out. Health answers and chats are not among them. On a staff phone or computer this includes member records.',
          'The app\'s own files.',
        ]} />
        <p className="mt-3">You can clear these in your browser settings. Doing so may log you out.</p>
      </>
    ),
  },
  {
    title: 'Changes to this policy',
    body: <p>This page changes when what the app does changes.</p>,
  },
]

export default function PrivacyPage() {
  const publicPage = useLocation().pathname === '/privacy'
  const gym = useGymProfile().data
  return (
    <article className="mx-auto max-w-[65ch] text-lg leading-8 lg:text-base lg:leading-7">
      {/* In the app it has the usual title row with its back arrow. */}
      {publicPage ? <h1 className="text-4xl font-black">Privacy policy</h1> : <PageHead title="Privacy policy" />}
      <p className="mt-4">
        {gym?.gym_name ?? 'The gym'} runs this app. This page says in plain words how it uses your personal data. Questions? See{' '}
        <a href="#contact" className="underline">Contact</a>.
      </p>

      <div className="mt-8 flex flex-col gap-8">
        {SECTIONS.map((s) => (
          <section key={s.title} id={s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}>
            <h2 className="text-xl font-extrabold">{s.title}</h2>
            <div className="mt-3">{s.body}</div>
          </section>
        ))}
        <section id="contact">
          <h2 className="text-xl font-extrabold">Contact</h2>
          <p className="mt-3">
            Ask at the front desk of {gym?.gym_name ?? 'the gym'}
            {[gym?.address, gym?.city, gym?.state, gym?.postal_code].some(Boolean) && `, ${[gym?.address, gym?.city, gym?.state, gym?.postal_code].filter(Boolean).join(', ')}`}.
          </p>
          {gym?.public_phone && <p className="mt-2">Phone: {gym.public_phone}</p>}
          {gym?.public_email && <p className="mt-2 break-words">Email: {gym.public_email}</p>}
        </section>
      </div>

      {/* Only on the public page: inside the app the tabs are the way back, and "/" is the public site. */}
      {publicPage && (
        <p className="mt-12">
          <Link to="/" className="inline-flex min-h-11 items-center text-muted-foreground underline">Back to home</Link>
        </p>
      )}
    </article>
  )
}
