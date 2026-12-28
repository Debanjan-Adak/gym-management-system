// Where a problem can have happened: each role's own screens by the names on its menus.

export const ROLES = ['member', 'trainer', 'reception', 'owner'] as const
export type Role = (typeof ROLES)[number]
export type Place = { value: string; label: string; group: string }
export const SOMEWHERE = 'else'

type Groups = Record<string, [path: string, label: string][]>
const SCREENS: Record<Role, Groups> = {
  member: {
    'Main': [['dashboard', 'Home'], ['workouts', 'Workouts'], ['attendance', 'Attendance'], ['membership', 'Plan'], ['more', 'More']],
    'Training': [['records', 'Records'], ['progress', 'Progress'], ['leaderboard', 'Leaderboard'], ['trainer', 'My trainer'], ['nutrition', 'Nutrition'], ['occupancy', 'In the gym']],
    'Account': [['notifications', 'Notifications'], ['chat', 'Chat'], ['community', 'Community'], ['complaints', 'Complaints'], ['profile', 'Profile'], ['privacy', 'Privacy policy']],
  },
  trainer: {
    'Main': [['home', 'Home'], ['clients', 'Clients'], ['workouts', 'Workouts'], ['schedule', 'Schedule'], ['more', 'More']],
    'Messages': [['messages', 'Send messages'], ['chat', 'Chat'], ['community', 'Community'], ['notifications', 'Notifications']],
    'Other': [['leaderboard', 'Leaderboard'], ['invitations', 'Invites'], ['pay', 'My pay slip']],
  },
  reception: {
    'Main': [['desk', 'Desk'], ['members', 'Members'], ['registrations', 'Registrations'], ['fingerprints', 'Fingerprints'], ['more', 'More']],
    'Billing': [['payments', 'Payments'], ['bills', 'Bills'], ['dues', 'Dues'], ['pay', 'My pay slip']],
    'Messages': [['messages', 'Send messages'], ['community', 'Community'], ['notifications', 'Notifications'], ['leaderboard', 'Leaderboard'], ['invitations', 'Invites']],
  },
  owner: {
    'Main': [['dashboard', 'Overview'], ['members', 'Members'], ['payments', 'Payments'], ['more', 'More']],
    'People': [['team', 'Team and pay'], ['trainers', 'Trainers'], ['receptionists', 'Receptionists'], ['attendance', 'Attendance'], ['devices', 'Fingerprint readers'], ['registrations', 'Registrations']],
    'Money': [['reports', 'Reports'], ['expenses', 'Expenses'], ['bills', 'Bills'], ['dues', 'Dues'], ['plans', 'Plans'], ['services', 'Services']],
    'Members': [['groups', 'Groups'], ['messages', 'Messages'], ['complaints', 'Complaints'], ['community', 'Community'], ['leaderboard', 'Leaderboard'], ['notifications', 'Notifications']],
    'Gym': [['settings', 'Gym settings'], ['public-profile', 'Public profile'], ['closures', 'Holidays'], ['equipment', 'Equipment'], ['downloads', 'Downloads'], ['account', 'Password']],
  },
}

export const placesFor = (role: Role): Place[] => [
  ...Object.entries(SCREENS[role]).flatMap(([group, list]) => list.map(([path, label]) => ({ value: `/${role}/${path}`, label, group }))),
  { value: SOMEWHERE, label: 'Somewhere else', group: 'Other places' },
]

export const roleOf = (pathname: string): Role => ROLES.find((r) => pathname.startsWith(`/${r}/`)) ?? 'member'

/** The listed screen a page belongs to (a member's page belongs to Members). */
export const placeValue = (role: Role, pathname: string) =>
  placesFor(role).filter((p) => pathname === p.value || pathname.startsWith(`${p.value}/`)).sort((a, b) => b.value.length - a.value.length)[0]?.value ?? SOMEWHERE

/** The page the person was on before opening the menu, from the back trail (components/shared/navTrail), read before
 *  the menu page is added to it. Falls back to the page on screen. */
export function cameFrom(role: Role, trail: string | null, pathname: string) {
  try {
    const last = (JSON.parse(trail ?? '') as { last?: unknown }).last
    if (typeof last === 'string' && last.startsWith(`/${role}/`)) return last
  } catch { /* no trail yet */ }
  return pathname
}
