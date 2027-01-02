// The app's own words about phone alerts, in one place. The words the alerts themselves carry are in
// supabase/functions/send-push/texts.ts.
export type Area = 'member' | 'trainer' | 'owner' | 'reception'

export const ROW_TITLE = 'Alerts on this device'
export const TURN_ON = 'Turn on notifications'

/** One line saying what comes, said before the browser is asked. */
export const COMES: Record<Area, string> = {
  member: 'Session reminders, bills, replies and a few short reminders.',
  trainer: 'Your sessions, new clients and their messages.',
  owner: 'Complaints, sign-ups, reader and equipment problems, and the day’s count.',
  reception: 'New sign-ups and fingerprint reader problems.',
}

type Kind = { kind: string; label: string; note: string }
export const KINDS: Record<Area, { title: string; kinds: Kind[] }[]> = {
  member: [
    {
      title: 'From the gym',
      kinds: [
        { kind: 'sessions', label: 'Sessions', note: 'Booked, moved, cancelled, 1 hour before' },
        { kind: 'plan', label: 'Plan and bills', note: 'Bills, payments, plan ending' },
        { kind: 'messages', label: 'Trainer messages', note: 'Once until you open the chat' },
        { kind: 'complaints', label: 'Complaint replies', note: 'When yours gets an update' },
      ],
    },
    {
      title: 'Reminders',
      kinds: [
        { kind: 'coming', label: 'Coming today?', note: 'Before your usual time' },
        { kind: 'food', label: 'Breakfast', note: '9:30 am, if you log food' },
        { kind: 'protein', label: 'Protein goal', note: '7:30 pm, if you’re short' },
        { kind: 'board', label: 'Leaderboard', note: 'Good news only, once a week' },
      ],
    },
  ],
  trainer: [{
    title: 'Send me',
    kinds: [
      { kind: 'sessions', label: 'Sessions', note: 'Changes and 30 minutes before' },
      { kind: 'clients', label: 'New clients', note: 'When one is given to you' },
      { kind: 'messages', label: 'Client messages', note: 'Once until you open the chat' },
    ],
  }],
  owner: [{
    title: 'Send me',
    kinds: [
      { kind: 'complaints', label: 'Complaints', note: 'When one is raised' },
      { kind: 'signups', label: 'Sign-ups', note: 'Waiting for review' },
      { kind: 'device', label: 'Fingerprint reader', note: 'Offline for 15 minutes' },
      { kind: 'equipment', label: 'Equipment', note: 'When a problem is reported' },
      { kind: 'day', label: 'End of day', note: 'Visits and payments at closing' },
    ],
  }],
  reception: [{
    title: 'Send me',
    kinds: [
      { kind: 'signups', label: 'Sign-ups', note: 'Waiting for review' },
      { kind: 'device', label: 'Fingerprint reader', note: 'Offline for 15 minutes' },
    ],
  }],
}

/** Said under a reminder that stopped itself after five in a row were not opened. */
export const PAUSED = 'Paused: not opened lately. Switch off and on.'

export const STATE = {
  install: { body: 'On an iPhone, add markr. to the home screen first.', steps: ['In Safari, tap Share.', 'Tap Add to Home Screen.', 'Open markr. from the new icon and come back here.'] },
  blocked: { body: 'Notifications are blocked for markr. on this device.', steps: ['Tap the icon beside the address, then Permissions.', 'Set Notifications to Allow, then reload.', 'Installed app: phone Settings, Apps, markr., Notifications.'] },
  unsupported: { body: 'This browser can’t show notifications. Try Chrome, Edge or Safari.', steps: [] },
  'not-ready': { body: 'Notifications are not available yet.', steps: [] },
}
