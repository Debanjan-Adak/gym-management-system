import { Link, useLocation } from 'react-router'

// The policy text lives in .md/PRIVACY_POLICY.md (Part 2). Keep the two in step. Items in [BRACKETS] are for the owner to fill
// in or for a lawyer to confirm before this page goes live.

type Section = { title: string; body: React.ReactNode }

const List = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="mt-2 flex list-disc flex-col gap-2 pl-6">
    {items.map((it, i) => <li key={i}>{it}</li>)}
  </ul>
)

const SECTIONS: Section[] = [
  {
    title: 'Who we are',
    body: (
      <p>
        This app is run by [GYM LEGAL NAME] ("we"), of [GYM REGISTERED ADDRESS]. We decide why and how your personal data is
        used. Under India's Digital Personal Data Protection Act, 2023 we are the "Data Fiduciary". You are the "Data Principal".
      </p>
    ),
  },
  {
    title: 'What this policy covers',
    body: (
      <p>
        This policy covers the markr. app and website, and the fingerprint reader at the gym. It tells you what we collect, why,
        who sees it, how long we keep it, and what you can do about it. It follows the Digital Personal Data Protection Act, 2023
        and the Rules made under it, and the Information Technology Act, 2000 with the SPDI Rules, 2011. [LEGAL REVIEW REQUIRED:
        confirm which rules are in force on the date you publish.]
      </p>
    ),
  },
  {
    title: 'What we collect',
    body: (
      <>
        <p>We collect only what the gym needs to run your membership.</p>
        <List items={[
          <><strong>Account details:</strong> name, email, mobile number, date of birth, gender, address and profile photo.</>,
          <><strong>Emergency contact:</strong> the name and number of the person you tell us to call. Please make sure they are happy to be listed.</>,
          <><strong>Health details:</strong> the health form you fill when you join. It asks about medical conditions, medicines, injuries, surgery, allergies, pain, doctor's clearance, sleep, stress, smoking, alcohol, diet and fitness goals. This is sensitive information.</>,
          <><strong>Body measurements:</strong> height, weight, body fat, muscle mass, blood pressure, resting pulse, tape measurements and fitness test results, entered by you or by staff.</>,
          <><strong>Workouts and food:</strong> workouts you log, personal records, and meals you log with calories and nutrients.</>,
          <><strong>Visits:</strong> the time you enter and leave the gym, taken from the fingerprint reader or entered by staff.</>,
          <><strong>Payments:</strong> plan, amount, date, method (for example cash or UPI), reference number and invoices. Staff record these by hand. We do not take payments in the app and we do not store your card or bank details.</>,
          <><strong>Messages and posts:</strong> chat messages with staff and trainers, community posts and photos, comments, and complaints you raise.</>,
          <><strong>Notifications:</strong> reminders and notices we send to your app inbox.</>,
          <><strong>Sign-in details:</strong> your email and a password. We store the password in a protected form that staff cannot read.</>,
          <><strong>Trainers and staff:</strong> the same account details, plus qualifications, certificates, shifts and pay records.</>,
        ]} />
      </>
    ),
  },
  {
    title: 'Your fingerprint',
    body: (
      <>
        <p>
          The app and our servers do not store your fingerprint image or fingerprint template. Our database holds only a
          number that links you to your place on the reader. When you tap, the reader sends us that number and the time.
        </p>
        <p className="mt-3">
          The reader itself may keep your fingerprint template inside the device. [CONFIRM WITH THE READER SUPPLIER: where the
          template is kept, whether it is encrypted, and how it is deleted.] The reader also receives your name and status so it can
          greet you.
        </p>
      </>
    ),
  },
  {
    title: 'How we collect it',
    body: (
      <List items={[
        'From you: when you fill the join form, edit your profile, log a workout or meal, send a message or raise a complaint.',
        'From gym staff: front desk and trainers add or correct your details, measurements, payments and attendance.',
        'From the fingerprint reader: your visit times.',
        'From your device: a sign-in session and a few settings, described under "Cookies and storage" below.',
      ]} />
    ),
  },
  {
    title: 'Why we use it',
    body: (
      <>
        <List items={[
          'To create your account and run your membership, plan, renewals and dues.',
          'To record visits and show a headcount of people inside.',
          'To keep you safe in training. Your trainer uses your health answers to plan sensible workouts.',
          'To record payments and give you invoices.',
          'To let you chat with staff, post in the community, and raise complaints.',
          'To send you notices about your membership and the gym.',
          'To help with logging meals and finding exercises (see "AI features").',
          'To keep the system secure and to meet legal duties.',
        ]} />
        <p className="mt-3">We do not use your data for advertising. We do not track you across other sites. We do not sell your data.</p>
      </>
    ),
  },
  {
    title: 'Your consent',
    body: (
      <>
        <p>
          We use your data because you agree to it when you join, and for the few uses the law allows without asking, such as
          meeting a legal duty. You can say no to anything that is optional. If you say no to something the gym needs to run your
          membership, we may not be able to give you that service.
        </p>
        <p className="mt-3">
          You can take back your consent at any time. Tell the front desk or write to the Grievance Officer below. It is as easy to
          withdraw as it was to give. After you withdraw, we stop using your data for that purpose and delete it unless a law
          requires us to keep it. Anything done before you withdrew stays valid.
        </p>
        <p className="mt-3">[LEGAL REVIEW REQUIRED: the consent request must be separate, clear and in plain language. Confirm the sign-up wording.]</p>
      </>
    ),
  },
  {
    title: 'Who can see your data',
    body: (
      <>
        <List items={[
          <><strong>You</strong> see your own data.</>,
          <><strong>Owner and front desk</strong> see member records, including health answers, attendance and payments, so they can run the gym.</>,
          <><strong>Your trainer</strong> sees your details and progress if you are their client. A trainer does not see members who are not their clients.</>,
          <><strong>Other members</strong> see only what you post in the community. They see a headcount of people inside the gym, never names.</>,
        ]} />
        <p className="mt-3">Our systems check these rules on the server, not only on your screen.</p>
      </>
    ),
  },
  {
    title: 'Who else handles your data',
    body: (
      <>
        <p>We use these companies to run the app. They process data for us under our instructions. They do not use it for their own purposes.</p>
        <List items={[
          <><strong>Supabase</strong> hosts our database, sign-in and file storage. Region: [CONFIRM REGION].</>,
          <><strong>Cloudflare</strong> stores photos (profile photos, community photos, equipment and branding images) and runs the AI model described below.</>,
          <><strong>Your hosting provider for this website:</strong> [CONFIRM WEB HOST].</>,
          <><strong>WhatsApp or SMS:</strong> staff sometimes open WhatsApp to message you from their own phone. That message then follows WhatsApp's own policy.</>,
        ]} />
        <p className="mt-3">
          We share data with the government, courts or police only when the law requires it. We do not sell or rent your data.
          [LEGAL REVIEW REQUIRED: sign a written data processing agreement with each company above.]
        </p>
      </>
    ),
  },
  {
    title: 'AI features',
    body: (
      <>
        <List items={[
          <><strong>Food logging:</strong> when you type a meal such as "2 rotis and dal", the sentence goes to an AI model on Cloudflare Workers AI. The model only splits it into foods and weights. The nutrition numbers come from our own food table.</>,
          <><strong>Exercise search:</strong> the exercise name you type goes to the same AI model to suggest exercises.</>,
          <><strong>Owner assistant:</strong> the owner can ask questions about the gym. Our server runs fixed lookups and sends the results to the AI model to write a short summary. These results can include member names, phone numbers and emails.</>,
        ]} />
        <p className="mt-3">
          The AI does not make decisions about you. We do not send your health answers to the AI. We log that a request was made,
          not what it said. [CONFIRM WITH CLOUDFLARE: whether inputs are kept or used for training.]
        </p>
      </>
    ),
  },
  {
    title: 'Where your data is stored',
    body: (
      <p>
        Your data is stored on Supabase in [CONFIRM REGION] and photos on Cloudflare R2. If any of it is stored outside India, we
        will say so here. The law allows transfer outside India except to countries the Government of India restricts.
        [LEGAL REVIEW REQUIRED]
      </p>
    ),
  },
  {
    title: 'How long we keep it',
    body: (
      <>
        <List items={[
          'Chat messages: deleted automatically each week. Messages older than the start of the previous week are removed.',
          'Community post photos: deleted after 1 year.',
          'Account, health, body, workout, food, attendance and payment records: [OWNER TO DECIDE: for example while you are a member and for N years after your membership ends].',
          'Payment records and invoices: [LEGAL REVIEW REQUIRED: kept as long as tax and accounting law requires].',
          'Security logs: [LEGAL REVIEW REQUIRED: the Rules require some logs to be kept for at least one year].',
        ]} />
        <p className="mt-3">
          When we no longer need your data for its purpose, and no law makes us keep it, we delete it. When a member is removed by
          staff today, the account is locked and the record is archived. [OWNER TO DECIDE: when archived records are permanently deleted.]
        </p>
      </>
    ),
  },
  {
    title: 'Your rights',
    body: (
      <>
        <p>Under the DPDP Act you can:</p>
        <List items={[
          'Ask for a summary of the personal data we hold about you, who we shared it with, and why.',
          'Ask us to correct, complete or update your data. You can also edit most of it in your profile.',
          'Ask us to erase your data. We will do so unless a law requires us to keep it.',
          'Withdraw your consent at any time.',
          'Complain to us about how we handle your data, and get a reply.',
          'Nominate another person to use these rights for you if you die or cannot act for yourself.',
        ]} />
        <p className="mt-3">
          To use a right, tell the front desk or write to the Grievance Officer below. We may ask you to prove who you are first.
          We will reply within [OWNER TO DECIDE: number of days; the law allows at most 90 days for grievances. LEGAL REVIEW REQUIRED].
        </p>
        <p className="mt-3">
          If we do not solve your complaint, you can complain to the Data Protection Board of India. [LEGAL REVIEW REQUIRED:
          the Board usually expects you to use our grievance route first.] You must give true details and not file false complaints.
        </p>
      </>
    ),
  },
  {
    title: 'Grievance Officer',
    body: (
      <>
        <p>Send questions, requests and complaints about your data to:</p>
        <p className="mt-2">
          Name: [GRIEVANCE OFFICER NAME]<br />
          Email: [GRIEVANCE OFFICER EMAIL]<br />
          Phone: [GRIEVANCE OFFICER PHONE]<br />
          Address: [GYM REGISTERED ADDRESS]
        </p>
        <p className="mt-3">We will acknowledge you within [OWNER TO DECIDE] days and reply within [OWNER TO DECIDE] days.</p>
      </>
    ),
  },
  {
    title: 'Under-18s',
    body: (
      <>
        <p>
          If you are under 18, a parent or legal guardian must agree before we collect or use your data. We will ask for proof that
          they are your parent or guardian. We do not track or watch the behaviour of children for advertising, and we do not
          show them ads.
        </p>
        <p className="mt-3">[LEGAL REVIEW REQUIRED: the sign-up form does not yet ask for a parent's consent. Build this before the gym admits under-18s.]</p>
      </>
    ),
  },
  {
    title: 'Keeping your data safe',
    body: (
      <>
        <List items={[
          'Data travels over encrypted connections (HTTPS).',
          'Passwords are stored in protected form. Secret keys never reach your phone or browser.',
          'Every table has access rules in the database itself, so one member cannot read another member\'s record.',
          'Photos use random file names. Staff-only actions are recorded in an audit log.',
        ]} />
        <p className="mt-3">
          No system is perfectly safe. If a breach puts your data at risk, we will tell you and the Data Protection Board of India
          as the law requires. [LEGAL REVIEW REQUIRED]
        </p>
      </>
    ),
  },
  {
    title: 'Cookies and storage',
    body: (
      <>
        <p>We use no advertising or analytics cookies and no tracking tools. We store only what the app needs to work on your device:</p>
        <List items={[
          'A sign-in session, so you stay logged in.',
          'Your light or dark theme choice.',
          'Short-lived form drafts and your place in the app, kept until you close the tab or log out.',
          'App files cached by the installed app (a service worker), so the app opens fast and works with a weak connection.',
        ]} />
        <p className="mt-3">You can clear these in your browser settings. Doing so may log you out.</p>
      </>
    ),
  },
  {
    title: 'Changes to this policy',
    body: (
      <p>
        If we change this policy in a way that matters, we will tell you in the app before it starts. The date at the top shows
        the latest version.
      </p>
    ),
  },
  {
    title: 'Governing law',
    body: <p>This policy is governed by the laws of India. [LEGAL REVIEW REQUIRED: add the courts of [CITY].]</p>,
  },
]

export default function PrivacyPage() {
  const publicPage = useLocation().pathname === '/privacy'
  return (
    <article className="mx-auto max-w-[65ch] text-base leading-7">
      <h1 className="text-4xl font-black">Privacy policy</h1>
      <p className="mt-2 text-muted-foreground">Effective date: [EFFECTIVE DATE]. Last updated: [LAST UPDATED DATE].</p>
      <p className="mt-4">
        We keep this short and plain. It explains how [GYM LEGAL NAME] uses your personal data in markr. Questions? See{' '}
        <a href="#grievance-officer" className="underline">Grievance Officer</a>.
      </p>

      <div className="mt-8 flex flex-col gap-8">
        {SECTIONS.map((s) => (
          <section key={s.title} id={s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}>
            <h2 className="text-xl font-extrabold">{s.title}</h2>
            <div className="mt-3">{s.body}</div>
          </section>
        ))}
      </div>

      {/* Only on the public page: inside the app the tabs are the way back, and "/" is the public site. */}
      {publicPage && (
        <p className="mt-12 text-base text-muted-foreground">
          <Link to="/" className="underline">Back to home</Link>
        </p>
      )}
    </article>
  )
}
