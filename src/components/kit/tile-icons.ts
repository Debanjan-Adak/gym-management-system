import {
  Archive, ArrowUUpLeft, Barbell, CalendarCheck, CheckCircle, ClipboardText, Clock, ClockCountdown, CurrencyInr, HandCoins, Handshake,
  HourglassMedium, IdentificationCard, Money, PersonSimpleRun, PlayCircle, Prohibit, Receipt, ShareNetwork, Timer, TrendUp, UserMinus, UserPlus, UsersThree, Wallet, Wrench, XCircle,
  WarningCircle, type Icon,
} from '@phosphor-icons/react'

/** The icon a figure tile gets from its name when it is not given one, so the same name has the same icon on every page. */
export const TILE_ICON: Record<string, Icon | undefined> = {
  // Money
  Profit: TrendUp, Revenue: Money, Collected: Money, 'Paid today': Money, 'To collect': HandCoins, Expenses: Receipt, Refunds: ArrowUUpLeft, Refunded: ArrowUUpLeft,
  'To pay': Wallet, Salaries: Money, 'Cut for lateness': Clock, 'Trainers brought in': HandCoins, Spent: CurrencyInr,
  'Your share': Handshake, 'Gym’s share': Handshake, 'Trainer share': Wallet,
  // People
  Members: UsersThree, Active: CheckCircle, 'Ending soon': HourglassMedium, Ending: HourglassMedium, 'Inside now': PersonSimpleRun, Expired: XCircle, Clients: UsersThree, 'Client visits': CalendarCheck,
  Visits: CalendarCheck, 'Visits today': CalendarCheck, 'New plans': UserPlus, Stayed: IdentificationCard, 'Total staff': UsersThree, Present: CheckCircle, Absent: UserMinus, Late: Clock,
  // Bills and payments
  Due: ClockCountdown, Paid: CheckCircle, Pending: ClockCountdown, Void: Prohibit,
  // Equipment and complaints
  Working: Barbell, Repair: Wrench, Retired: Archive, 'Open issues': WarningCircle, Open: ClipboardText, New: WarningCircle, Closed: CheckCircle, 'To share': ShareNetwork,
  // Times
  'Best day': CalendarCheck, 'Best time': Timer, 'In progress': PlayCircle,
}
