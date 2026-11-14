# Gym Management System: what exists today

A mobile-first PWA for running one gym, built with React, TypeScript, Vite, Tailwind and Supabase (Postgres, Auth, RLS, Realtime). This file describes what is **built and working in the code now**. Anything not listed here is not built.

Last updated: 14 Nov 2026 (Iteration 1, in progress).

## Status at a glance

| Area | Status |
|---|---|
| Public site (home, plans, trainers, equipment, offers) | Built |
| Login, forgot password, reset password | Built |
| Role-based routing and access screen | Built |
| Member app: home, plan, busy, notifications, profile | Built |
| Member app: my trainer, complaints | Built |
| Member app: workouts, chat, community, attendance | Screens say "Not available yet" |
| Trainer, Reception, Owner areas | Placeholder only (sign-in works, then "not built yet") |
| Registration by invitation, memberships, payments, attendance hardware, push | Not built in the app |

## Running it

```
npm install
cp .env.example .env.local      # then fill in the publishable key
npm run dev                     # http://localhost:5173
npm run build                   # type-check + production build
```

`.env.local` needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Only the publishable key is ever used in the browser. The service-role key must never be added to this app.

## Roles

There are four gym roles: `OWNER`, `RECEPTIONIST`, `TRAINER`, `MEMBER`. A role can be `ACTIVE` or `SUSPENDED`; only active roles count. If a user has several active roles they land in the highest one in this order: Owner, Receptionist, Trainer, Member. Route guards are for convenience only. The database (row level security) decides what data a person can actually read or write.

## Routes

### Public (no login)

| Route | What it shows |
|---|---|
| `/` | Gym name, description, address and contact; tiles to Plans, Trainers, Equipment, Offers; a "Log in" strip |
| `/plans` | Active membership plans with price and duration |
| `/trainers` | Trainers with bio, experience, specializations and verified qualifications |
| `/equipment` | Public equipment grouped by category; maintenance items are flagged |
| `/offers` | Published public offers that have not expired |
| `/login` | Email and password sign-in (signed-in users are sent to their area) |
| `/forgot-password` | Request a password reset email |
| `/reset-password` | Set a new password from the emailed link |
| `/no-access` | Shown to signed-in users with no active role |
| any other path | Redirects to `/` |

There is no public sign-up. Membership is by invitation only.

### Member (requires an active MEMBER role)

| Route | Screen |
|---|---|
| `/member` | Redirects to `/member/dashboard` |
| `/member/dashboard` | Home: membership, live count, arrival vote, notifications |
| `/member/membership` | Current membership and payment history |
| `/member/occupancy` | Live count and arrival vote |
| `/member/notifications` | Inbox |
| `/member/profile` | Your details, password reset, log out |
| `/member/more` | Menu of the other screens and Log out |
| `/member/trainer` | Your assigned trainer |
| `/member/complaints` | Your complaints and their status |
| `/member/complaints/new` | Write a new complaint |
| `/member/complaints/:id` | One complaint with its messages |
| `/member/workouts`, `/member/attendance`, `/member/chat`, `/member/community` | "Not available yet" |

### Other roles

| Route | Role | Current state |
|---|---|---|
| `/trainer/*` | TRAINER | Placeholder: change password and Log out |
| `/reception/*` | RECEPTIONIST | Placeholder: change password and Log out |
| `/owner/*` | OWNER | Placeholder: change password and Log out |

A signed-out visitor who opens a protected route goes to `/login`. A signed-in user who opens another role's area is sent to their own.

## Screens and what every control does

### Public header and navigation
- **Gym name (top left):** goes to `/`.
- **Log in (top right):** goes to `/login`.
- **Plans / Trainers / Equipment / Offers pills:** go to that page; the current one is highlighted. The row scrolls sideways on narrow phones.

### Home (`/`)
- Four tiles link to Plans, Trainers, Equipment and Offers.
- **Log in (orange strip):** goes to `/login`.
- Footer line shows the gym address.

### Plans, Trainers, Equipment, Offers
Read-only lists. Each shows a loading skeleton, a clear empty message if there is nothing yet, or an error with a **Try again** button that reloads the data. Plans shows the price in rupees and a note to pay at the front desk.

### Login (`/login`)
- **Email / Password:** both required. The email must look valid.
- **Log in:** signs in. On success you go to your role's home. On any failure it shows "Email or password is incorrect." and never says which part was wrong.
- **Forgot password?:** goes to `/forgot-password`.

### Forgot password (`/forgot-password`)
- **Send reset link:** asks Supabase to email a reset link that returns to `/reset-password`. When sent it always shows the same "If that email belongs to an account..." message, so nobody can learn whether an email has an account. If Supabase is rate-limiting emails it says "Too many requests. Wait a few minutes..." instead. The link opens on the same host it was requested from (or `VITE_APP_URL` if set), so open it on the device that runs the app.
- **Back to log in:** goes to `/login`.

### Reset password (`/reset-password`)
- Works only when opened from the emailed link. Without a valid link it shows "Link expired" and a **Request a new link** button.
- **Save password:** needs at least 12 characters and both fields to match. Saves the new password, signs you out, and sends you to `/login`. If the server rejects the password (for example it is too weak) its message is shown.

### No access (`/no-access`)
- **Log out:** signs out. Shown when an account has no active role.

### Member tab bar (bottom of every member screen)
Home, Plan, Busy, Train and More. The active tab is highlighted. **Train** currently opens "Not available yet".

### Member Home (`/member/dashboard`)
- **Membership card:** shows your current plan. For an active plan it shows days left (the end date counts as a day) and the end date. It also handles Frozen, Starts soon, Awaiting payment, Expired and Cancelled. With no membership it says "No membership yet. Ask at the front desk."
- **In the gym now:** the live number of people inside. It updates by itself when the count changes. It shows only a number, never who is there. Once the owner has set the gym's capacity it also shows a level (Quiet, Moderate, Busy or Full) with "of N". Until then it shows the count only.
- **Coming today? (orange card):** see Arrival vote below.
- **Notifications row:** shows "N unread" or "All read" and opens `/member/notifications`.

### Arrival vote
One vote per member per day, in Indian time.
- No vote yet: pick a time (defaults to the next full hour) and press **I'm coming** to save it.
- Vote saved: the card shows the time. **Change** lets you pick a new time and save again. **Cancel** marks today's vote cancelled; you can plan again afterwards.
- If saving fails it says "Couldn't save. Try again."

### Plan (`/member/membership`)
- Membership card, a reminder that renewing or freezing is done at the front desk, and a list of your payments (amount, method, date, and Paid / Pending / Failed). You cannot pay, renew or freeze in the app.

### Busy (`/member/occupancy`)
- Live count and the arrival vote, an **Expected today** list (how many members plan to arrive in each hour; counts only, no names), plus a placeholder where busy-time history will appear once attendance data exists.

### My trainer (`/member/trainer`)
- Shows your assigned trainer's name, experience, bio and specializations. If none is assigned it says so and points you to the front desk.

### Complaints (`/member/complaints`)
- Lists your own complaints, newest first, with a status (Received, Under review, In progress, Resolved, Not accepted). The **+** button opens the new-complaint form. Tap a complaint to open it.
- **New complaint:** choose what it is about (Equipment, Facility, Trainer, Staff, Management, Other), a title (3 to 100 characters) and what happened (10 to 2000 characters). A checkbox asks the owner to share it with other members after reviewing it; left unticked, the complaint stays private. **Send complaint** saves it as "Received" and opens it. You cannot publish a complaint to the community yourself.
- **Complaint page:** the details, whether it is private, waiting for review or shared, and the message thread. **Send** adds your message. Names of other people are not shown, so on your own complaint anyone else is labelled "Gym team".
- Voting on complaints and the community feed come with the Community screen.

### Notifications (`/member/notifications`)
- Newest first. Unread items are bold with a dot.
- **Mark read:** marks that notification as read. New notifications appear without reloading.

### Profile (`/member/profile`)
- Shows your name, email and phone (read-only; changes go through the front desk).
- **Change password:** current password, new password (12+ characters), confirm. The server enforces its strength rules and shows its own message if the password is refused. **Forgot it? Email me a reset link** sends a reset email instead.
- **Log out:** signs out and clears all locally cached account data.

### More (`/member/more`)
- Links to Notifications, Attendance, My trainer, Chat, Community, Complaints and Profile, plus **Log out**.

### Trainer, Reception and Owner placeholders
Show who is signed in, a **Change password** form (same as the member Profile) and a **Log out** button. The rest of the area is not built yet.

## Cross-cutting behaviour

- **Gestures (member and public screens):** swipe **left** to go back one step (it never leaves the app, and is ignored over inputs and sideways-scrolling lists); pull **down** from the top of a screen to refresh the data on it. Swipe right does nothing.
- **Navigation bar:** icon-only (Home, Plan, Busy, Train, More); the selected one is filled. Each icon has a hidden name for screen readers.
- **Offline banner:** a bar at the top says "You are offline. Changes can't be saved until you reconnect." whenever the phone has no connection.
- **Installable app (PWA):** a web app manifest and service worker are set up and the app shell is cached. Sign-in and data requests are never cached by the service worker. There is no in-app "Install" button or "update available" message yet.
- **Logout and account switching:** all cached account data is cleared.
- **Time and money:** dates use Asia/Kolkata; amounts are shown in rupees.
- **Privacy:** the live count never reveals who is in the gym.
- **Design:** dark, mobile-first, 48px touch targets. Colors, fonts and radii live in one file, `src/styles/tokens.css`, so the look can be changed in one place. A light theme is defined but there is no theme switch yet.

## How data is accessed
Everything goes straight to Supabase from the browser using the publishable key. Three small read-only database functions (gym capacity, my trainer, expected arrivals) give members just the safe slice of data they need; their SQL is in `supabase/migrations/`. What a person can see or change is enforced by database row level security, not by the app screens. Live updates (occupancy, notifications) use Supabase Realtime.

## Known limits today
- The gym has no capacity saved yet, so the busy level stays hidden until the owner sets one (there is no owner screen for it yet).
- No images are shown anywhere; there is no storage bucket for gym, equipment or trainer pictures yet.
- The gym profile and some sample rows in the dev database are test data.

## What is left to build

**Finish Iteration 1 (member app)**
- Workouts: see trainer-submitted sessions, confirm or dispute them, view workout plans.
- Chat (with attachments), Community feed with voting, Attendance history.
- Busy-time history chart.
- PWA polish: install prompt, "update available" message, and offline testing.
- An owner screen to set the gym capacity.
- Visual cleanup pass and a security check of access rules for every role.

**Later iterations**
- Registration by invitation and staff management (invitation links and QR, review queue, approve or reject, account creation, staff roles and suspension). Existing registration functions need a safety review first.
- Memberships and offline payments: create, renew, freeze, cancel, record payments, refunds, expiry and renewal reminders.
- Trainer area: clients, appointments, workout sessions and plans, certificates, targets.
- Reception and Owner areas: dashboards, members, payments, complaints, equipment, public profile, analytics.
- Attendance from the fingerprint device: secure event intake, occupancy updates, manual corrections.
- Push notifications.
- AI features: workout plan generation, owner analysis, complaint summaries.
- Final testing and hardening: role-by-role access tests, offline behaviour, deployment.
