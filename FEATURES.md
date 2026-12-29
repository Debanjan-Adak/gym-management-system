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
| Member app: attendance (own visits) | Built |
| Member app: workouts | Built: see workouts your trainer sent, confirm or dispute them |
| Member app: chat, community | Screens say "Not available yet" |
| Owner area: overview, lists, complaints, capacity, plans, equipment, public profile | Built (payments, registrations and staff editing not yet) |
| Fingerprint device endpoint (tap in, tap out), 12-hour auto-exit, trainer presence, attendance screens, device mock | Built and tested end to end (not yet tried with the real device) |
| Owner forecast of expected arrivals by hour | Built |
| New-member registration: invitation, form with fingerprint ID, review, account creation, automatic fingerprint link | Built (staff screens not yet tried signed in; the original server functions behind them are unreviewed) |
| Trainer and Reception areas | Placeholder only (sign-in, change password, log out) |
| Registration by invitation, memberships, payments, attendance hardware, push | Not built in the app |

## Running it

```
npm install
cp .env.example .env.local      # then fill in the publishable key
npm run dev                     # http://localhost:5173
npm run build                   # type-check + production build
```

`.env.local` needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Only the publishable key is ever used in the browser. The service-role key must never be added to this app.

## Folder structure

```
gym-management-system/
├── src/                          FRONTEND (React + TypeScript), everything the browser runs
│   ├── main.tsx                  App entry: query client, then <App />
│   ├── App.tsx                   Wraps the router in the sign-in provider
│   ├── index.css                 Tailwind setup and mobile base styles
│   ├── app/
│   │   └── router.tsx            Every route, and which screens load lazily
│   ├── styles/
│   │   └── tokens.css            Colors, fonts, radii: change the look here
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts         The one Supabase connection (publishable key only)
│   │   │   └── database.types.ts Generated from the live database (do not edit by hand)
│   │   ├── query-client.ts       Data-fetching cache settings
│   │   ├── format.ts             Rupee and date formatting
│   │   └── utils.ts              Small shared helper (from shadcn)
│   ├── components/
│   │   ├── ui/                   shadcn base components
│   │   └── shared/               Reusable pieces: form field, list states, offline banner,
│   │                             swipe and pull-to-refresh, "not available yet" block
│   └── features/                 One folder per area of the app
│       ├── auth/                 Sign-in session, login, forgot/reset password, change password,
│       │                         role routing and guards
│       ├── public/               Home, plans, trainers, equipment, offers (no login)
│       ├── member/               Member app (home, plan, busy, notifications, profile, trainer)
│       │   └── complaints/       Member complaints
│       ├── owner/                Owner app (overview, members, payments, complaints, more...)
│       └── areas/                Placeholders for trainer and reception, not built yet
├── supabase/                     BACKEND (database) files kept in this repo
│   └── migrations/               SQL changes made to the database, in order
├── public/                       Static files: icons, favicon (the installable-app assets)
├── index.html                    Page shell
├── vite.config.ts                Build setup, including the installable-app (PWA) settings
├── package.json                  Dependencies and the npm commands
├── .env.example                  Names of the settings you need in your own .env.local
├── FEATURES.md                   This file
└── tsconfig*.json, components.json, .oxlintrc.json   Tooling settings
```

### Where the backend lives
- **The backend is Supabase, hosted online** (project `gym-management-dev`). It is not a server inside this repo. It provides the database, sign-in, access rules (row level security), live updates, file storage and the Edge Functions.
- **In this repo:** `supabase/migrations/` (SQL for database changes made from here) and `supabase/functions/` (the two hardware Edge Functions, already deployed), plus `scripts/` and `hardware/` for the device mock and example. There are several; for example `member_read_helpers` (three read-only functions that give members the gym capacity, their trainer, and expected arrivals) and `owner_manage_complaints_and_capacity` (owner-only functions to change a complaint's status, review a share request, and set the capacity). Both are already applied to the hosted database.
- **Not in this repo:** the original database tables and access rules (created earlier directly in Supabase), and the source code of the other deployed Edge Functions (registration and public-info functions). That code was written on a teammate's machine. To change them, get the source from that teammate or download it with the Supabase CLI.
- **The fingerprint device talks to the backend** through the `hardware-attendance-events` Edge Function, never directly to the database.
- **The frontend talks to the backend directly** from the browser, using the publishable key in `.env.local`. There is no separate API server.

### Where to find things
| I want to change... | Look in |
|---|---|
| A route or which screen opens | `src/app/router.tsx` |
| What a member screen shows | `src/features/member/` |
| What an owner screen shows | `src/features/owner/` |
| Colors, fonts, rounding | `src/styles/tokens.css` |
| How data is loaded for a screen | the `api.ts` file next to that screen |
| Who can see or change data | Supabase access rules (database policies), not the frontend |
| The database structure | Supabase dashboard, plus `supabase/migrations/` for changes made here |

### Every file, and what it does

Paths are from the project root. Frontend files are all under `src/`; backend files are only under `supabase/`.

**Project root (tooling and settings)**

| File | What it does |
|---|---|
| `package.json` | Dependencies and the npm commands (`dev`, `build`, `lint`) |
| `index.html` | The single HTML page; sets the phone viewport and theme color |
| `vite.config.ts` | Build setup: React, Tailwind, the `@/` import shortcut, and the installable-app (PWA) manifest and service worker |
| `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | TypeScript settings |
| `components.json` | shadcn component settings |
| `.oxlintrc.json` | Linter settings |
| `.env.example` | Names of the settings each developer puts in their own `.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, optional `VITE_APP_URL`) |
| `.gitignore` | What git skips (secrets, builds, local notes) |
| `scripts/esp32-mock.mjs` | A mock of the ESP32 fingerprint device, for demos and testing (Node, no installs) |
| `hardware/esp32_example.ino` | Untested example of the ESP32 side of the flow |
| `hardware/README.md` | Plain-language guide for the device developer: the request to send, the answers, retries, a test checklist and questions to answer |
| `.mcp.json` | Connects Claude Code to the Supabase project |
| `FEATURES.md` | This document |
| `public/favicon.svg`, `public/icons/icon.svg` | Browser tab icon and the installable-app icon (placeholders) |

**Backend (`supabase/`)**

| File | What it does |
|---|---|
| `supabase/migrations/20261114120000_member_read_helpers.sql` | Three read-only functions: gym capacity, my trainer, expected arrivals |
| `supabase/migrations/20261114150000_owner_manage_complaints_and_capacity.sql` | Three owner-only functions: set complaint status, review a share request, set gym capacity |
| `supabase/migrations/20261114180000_hardware_attendance.sql` | Device event intake (one atomic function), heartbeat, device registration, fingerprint-to-member links, and the staff event log |
| `supabase/migrations/20261114210000_attendance_toggle_and_auto_close.sql` | First tap in / next tap out, the 12-hour auto-exit for members, trainer presence, and the one constraint change that allows a system-closed visit |
| `supabase/migrations/20261114210500_schedule_stale_session_sweep.sql` | Runs the 12-hour sweep every 5 minutes |
| `supabase/migrations/20261114220000_fix_expected_arrivals_hour_bucket.sql` | Groups expected arrivals by Indian-time hour (was off by 30 minutes) |
| `supabase/migrations/20261114230000_owner_delete_complaint.sql` | Owner-only function that permanently deletes a complaint and logs it |
| `supabase/migrations/20261115100000_community_posts.sql` | Functions to create, review and delete community posts, plus the feed and "my posts" (the posts screens are not built yet) |
| `supabase/migrations/20261115103000_realtime_attendance_sessions.sql` | Sends check-ins and check-outs to the app instantly |
| `supabase/migrations/20261115220000_notify_appointments.sql` | Notifies the member when a training session is booked, moved or cancelled (a trigger, so it works whoever books it) |
| `supabase/migrations/20261115210000_staff_assign_trainer.sql` | Front desk and owner: list trainers, assign a trainer to a member (checks both roles, refuses duplicates and self-assignment, audited, notifies the member) and end an assignment. Tested as the receptionist, refused for a member |
| `supabase/migrations/20261115200000_trainer_my_clients.sql` | A trainer's own client list with names and plan status (trainers cannot read profiles directly); the draft, submit, confirm and appointment flow already worked through the existing row-level rules and was tested end to end |
| `supabase/migrations/20261115190000_staff_member_search.sql` | Front-desk member lookup (name, email or phone), staff only, 50 rows at most, with each member's current membership and whether they are inside |
| `supabase/migrations/20261115180000_membership_and_payments.sql` | Memberships and payments: sell or renew with the payment in one step (safe against double taps), freeze (1 to 30 days, extends the end date by the days actually frozen and pushes back a scheduled renewal), resume, cancel, refunds (staff request, the owner confirms, never more than the payment), a staff money summary, and a daily job at 00:05 Indian time that ends scheduled freezes, expires finished memberships, starts scheduled ones and sends a renewal reminder 3 days before the end. Tested as staff and refused for a member |
| `supabase/migrations/20261115160000_equipment_costs.sql` | A table of equipment costs the owner enters (maintenance, repair, parts, purchase, other), owner-only add, edit and delete functions that write the audit log, and the revenue function now counts these costs. Also grants owners read access to this table and to the trainer cut table (rows are still limited to owners by policy) |
| `supabase/migrations/20261115140000_owner_analytics_and_trainer_fees.sql` | Repair cost on equipment issues, a personal-training fee per trainer-client, the owner's cut per trainer, and owner-only functions for busy hours, visit stats, revenue, new vs renewed vs churned members and trainer stats. Each checks the OWNER role itself and was tested as refused for a member |
| `supabase/migrations/20261115120000_fingerprint_id_reservations.sql` | Hands out fingerprint IDs for new registrations from a counter that never repeats a number, tracks whether the finger was enrolled, and links it to the member when the account is created |
| `supabase/functions/registration-fingerprint/index.ts` | The new-member form calls this to get its fingerprint ID |
| `supabase/functions/hardware-enrollment/index.ts` | The reader calls this to ask which ID to enroll next and to report that a finger was enrolled |
| `supabase/functions/hardware-attendance-events/index.ts` | The web address the fingerprint device calls to send an IN or OUT scan |
| `supabase/functions/hardware-device-heartbeat/index.ts` | The web address the device calls to say it is alive |

**App core (`src/`)**

| File | What it does |
|---|---|
| `main.tsx` | Starts the app and the data-fetching cache |
| `App.tsx` | Puts the router inside the sign-in provider |
| `index.css` | Tailwind setup, the mobile base rules, and links the design tokens |
| `styles/tokens.css` | Colors, fonts, radii, spacing: the one place to change the look |
| `app/router.tsx` | Every route, the role guards, and lazy loading of each area |

**Shared code (`src/lib/`, `src/components/`)**

| File | What it does |
|---|---|
| `lib/supabase/client.ts` | The Supabase connection (publishable key only) |
| `lib/supabase/realtime.ts` | Live-update helper: gives every subscription its own channel so two screens can listen to the same table safely |
| `lib/supabase/database.types.ts` | Database types generated from the live project (do not edit by hand) |
| `lib/query-client.ts` | Data-fetching cache settings |
| `lib/csv.ts` | Builds and downloads CSV files in the browser, guarding against spreadsheet formulas |
| `lib/format.ts` | Rupee, date, time and duration formatting |
| `lib/useNow.ts` | A clock that ticks every minute, for "in the gym for 1h 20m" |
| `components/shared/Spinner.tsx` | The spinner shown while the app checks your sign-in or opens a link |
| `components/shared/Skeleton.tsx` | Loading outlines: single cards, list rows, the owner stat grid and a whole page |
| `components/shared/ToastHost.tsx` | The pop-up messages at the top of the screen |
| `components/shared/RowLink.tsx` | A menu row with an icon, a label and a chevron |
| `lib/toast.ts` | Where pop-up messages are queued from anywhere in the app |
| `lib/occupancy.ts` | The Quiet / Moderate / Busy / Full levels and their colors |
| `lib/app-url.ts` | The address used inside links and QR codes (set `VITE_APP_URL` for phones) |
| `lib/supabase/functions.ts` | Calls the server functions, with or without the signed-in user |
| `lib/utils.ts` | Small helper from shadcn |
| `components/ui/button.tsx` | shadcn button |
| `components/shared/Field.tsx` | Form pieces: labelled input, text area, dropdown and tick box (each with its error message), and the main button style |
| `components/shared/FullScreenMessage.tsx` | Centered title-and-text screen (loading, expired link, no access) |
| `components/shared/QueryState.tsx` | Loading, error-with-retry and empty states for any list |
| `components/shared/NotAvailable.tsx` | The "Not available yet" block |
| `components/shared/OfflineBanner.tsx` | The "You are offline" bar |
| `components/shared/GestureShell.tsx` | Swipe left to go back, pull down to refresh |
| `components/shared/FilterTabs.tsx` | Small All/Unread style tab switch with counts in the dot font |
| `features/staff/staff-api.ts`, `MembershipPanel.tsx`, `PaymentsPanel.tsx` | Shared by the owner and reception: sell or renew, freeze, resume, cancel, payments and refunds |
| `features/trainer/` | The trainer area: layout, pages (home, clients, workouts, schedule), data hooks |
| `features/member/WorkoutsPage.tsx` | Member view of sent workouts, confirm or dispute |
| `features/reception/` | The reception area: layout, desk and pages, data hooks |
| `components/shared/Select.tsx` | The form select: same `<option>` children as a native select, drawn as the rounded black and orange menu; works controlled or inside react-hook-form |
| `features/staff/TrainerPanel.tsx` | Assign and end a trainer for a member |
| `components/shared/Dropdown.tsx` | The styled dropdown used for periods, sorting and the revenue range |
| `components/shared/ListCard.tsx` | The one list style: a bordered card with an optional header (title, icon actions, tabs), dashed dividers, initials avatars and the name / action / target row |
| `components/shared/Figure.tsx` | The big number of a tile: one cap size, shrinks to fit the tile, fixed-height zone so tiles share a baseline |
| `components/shared/NotificationBell.tsx` | The bell at the top right of every phone screen, on the title line |
| `components/shared/SideNav.tsx` | PC navigation: a slim left icon rail that opens only on hover to show labels, with a More menu and log out. Hidden on phones |
| `public/fonts/doto-plain-zero.woff2` | Doto dot-matrix font (SIL OFL, licence beside it) with a plain zero. Used for numbers and status tags via the `--font-dot` token. Swap the token to change it |
| `components/shared/ErrorPages.tsx` | The custom 404 page, and the "Something went wrong" page shown if a screen breaks (with Reload and Go home) |

**Sign-in and roles (`src/features/auth/`)**

| File | What it does |
|---|---|
| `AuthProvider.tsx` | Keeps the signed-in session and the user's active roles; clears cached data on logout |
| `roles.ts` | The four roles, which area each opens, and the order used when someone has several |
| `guards.tsx` | Route guards: require a role, or bounce signed-in users away from login |
| `LoginPage.tsx` | Email and password sign-in |
| `ForgotPasswordPage.tsx` | Request a reset email |
| `ResetPasswordPage.tsx` | Set a new password from the emailed link |
| `password.ts` | Sends the reset email and reports rate limits; sets the link address |
| `ChangePasswordForm.tsx` | Change password (current, new, confirm); used by every role |
| `NoAccessPage.tsx` | Shown when an account has no active role |

**Public site (`src/features/public/`)**

| File | What it does |
|---|---|
| `api.ts` | Loads the gym profile, plans, trainers, equipment and offers |
| `PublicLayout.tsx` | Header, section pills and footer for the public pages |
| `HomePage.tsx`, `PlansPage.tsx`, `TrainersPage.tsx`, `EquipmentPage.tsx`, `OffersPage.tsx` | The five public pages |

**Member app (`src/features/member/`)**

| File | What it does |
|---|---|
| `api.ts` | Loads and saves member data: memberships, payments, live count, arrival vote, notifications, profile, capacity, trainer, expected arrivals |
| `dates.ts` | Indian-time date helpers (today, days between) |
| `MemberLayout.tsx` | The page frame: icon-only bottom bar on phones, the left rail on PC |
| `DashboardPage.tsx` | Home: puts the cards below together |
| `MembershipCard.tsx` | Plan name, days left, status |
| `OccupancyCard.tsx` | Live head count and busy level |
| `ArrivalVoteCard.tsx` | "Coming today?": save, change or cancel your planned time |
| `MembershipPage.tsx` | Membership plus payment history |
| `OccupancyPage.tsx` | Live count, vote and expected arrivals |
| `ExpectedArrivalsCard.tsx` | How many people plan to arrive each hour |
| `NotificationsPage.tsx` | Inbox card with All/Unread tabs, dashed dividers, Mark read |
| `InGymBanner.tsx` | The "You're in the gym" banner shown while you have an open visit |
| `useCheckInToasts.ts` | Shows the pop-up when you tap in or out at the door |
| `AttendancePage.tsx` | Your visits card with All/This month tabs, IN and OUT times |
| `TrainerPage.tsx` | Your assigned trainer |
| `ProfilePage.tsx` | Your details, change password, log out |
| `MorePage.tsx` | Menu of the other screens and Log out |
| `complaints/api.ts` | Loads and saves complaints and messages; the labels for categories and statuses |
| `complaints/ComplaintsPage.tsx` | Your complaints list |
| `complaints/NewComplaintPage.tsx` | The new-complaint form |
| `complaints/ComplaintDetailPage.tsx` | One complaint and its message thread |

**Owner app (`src/features/owner/`)**

| File | What it does |
|---|---|
| `MemberDetailPage.tsx` | One member: weekday summary, weekly calendar, visits |
| `WeekCalendar.tsx` | Monday-to-Sunday calendar with a block per visit |
| `TrainersPage.tsx` | Trainer stats, owner cut, client fees |
| `EquipmentPage.tsx` / `EquipmentDetailPage.tsx` | Equipment tiles; one item with its purpose, issues and repair costs |
| `UtilizationChart.tsx` | The busy-hours chart (Recharts) |
| `people-api.ts` | Member visits, trainer clients and fees, repair cost, equipment detail |
| `ist.ts` | Indian-time date helpers |
| `api.ts` | Loads owner data (overview numbers, members, payments, complaints and more) and runs the owner actions |
| `OwnerLayout.tsx` | The page frame: icon-only bottom bar on phones, the left rail on PC |
| `DashboardPage.tsx` | Overview tiles and latest complaints |
| `MembersPage.tsx` | All members with their latest membership |
| `PaymentsPage.tsx` | The last 100 payments |
| `ComplaintsPage.tsx` | All complaints |
| `ComplaintDetailPage.tsx` | One complaint, messages and reply box |
| `ManageComplaint.tsx` | Status picker, the share / keep-private buttons, and the two-step delete |
| `MorePage.tsx` | Owner menu and Log out |
| `SmallPages.tsx` | Team, Equipment (with issue status), Plans, Gym settings and Account screens |
| `PlanEditPage.tsx` | Create or edit a plan |
| `EquipmentEditPage.tsx` | Add or edit equipment |
| `PublicProfilePage.tsx` | Edit the public gym profile |
| `CapacityForm.tsx` | The gym capacity form on the settings screen |
| `AttendancePage.tsx` | Attendance screen: visits, fingerprint log, devices tabs |
| `DevicesPanel.tsx` | Register devices and link fingerprints to members |
| `ForecastPanel.tsx` | The expected-arrivals forecast by hour |
| `InvitationsPage.tsx` | Create invitation links and QR codes |
| `RegistrationsPage.tsx` | Review registrations, create accounts, link fingerprints |

**New-member form (`src/features/registration/`)**

| File | What it does |
|---|---|
| `RegisterPage.tsx` | The public form opened from an invitation: shows the fingerprint ID, collects name, email and phone, and submits for review |

**Trainer and Reception placeholders (`src/features/areas/`)**

| File | What it does |
|---|---|
| `AreaPlaceholder.tsx` | Temporary page: who is signed in, change password, log out |
| `trainer.tsx`, `reception.tsx` | Open the placeholder for those two roles |

**Kept on your computer only (not pushed)**

`CLAUDE.md`, `DESIGN.md`, `PRODUCT.md`, `TODO.md`, `docs/`, `design/`, the master specification, `.claude/` and `.env.local` are ignored by git on purpose.

## New-member registration and fingerprint IDs

**The flow**
1. **Invite.** The owner opens More > Invitations, enters the new member's name and an email or phone, and picks how long the link works (1 hour, 1 day or 7 days). The app shows a link and a QR code **once**.
2. **The member opens the form** (`/register/<token>`). The form asks the server for a **fingerprint ID** and shows it in a large tile: "Your fingerprint ID: 23". The name and email are prefilled from the invitation. Refreshing the form shows the same number.
3. **Enroll the finger.** Staff enroll the member's finger on the reader under that number. The reader reports it to the server (see `hardware/README.md`, section 8b). The Registrations screen then shows "Finger enrolled".
4. **The member submits** the form. Nothing is created yet; it waits for review.
5. **Staff approve** on Owner > More > Registrations (or reject with a reason), then press **Create account**. The server creates the login, gives the member role and emails a password-setup link.
6. **The fingerprint links itself.** When the account is created, the ID is linked to the new member automatically, and the very next tap at the door is recorded as theirs. This works in either order: if the finger is enrolled after the account exists, it links the moment the reader reports it. A **Link fingerprint now** button covers the rare case where it did not run.

**How the IDs stay unique**
- Fingerprint IDs come from a database counter. Two people opening the form at the same instant always get different numbers. This was tested with 10 forms opened in parallel: IDs 21 to 30, all different and in order.
- A number is **never reused**. If a registration is never approved, rejected, or abandoned, its number stays taken and the counter keeps moving up, so a later member can never collide with it. Gaps in the sequence are normal.
- One number per invitation. Refreshing or reopening the form returns the same number and does not use up a new one.
- The counter started after the highest ID already linked (the 20 demo members use 1 to 20), so the first real new member gets 21.
- The reader must enroll the number the form shows (or the next waiting number from the server). If it enrolled a number the server never handed out, the server refuses it.

**Screens**
- **Invitations:** a form (name, email, phone, link duration) and a list of recent invitations with their state (Waiting, Used, Cancelled).
- **Registrations:** each request shows the applicant, whether it is to review, approved or rejected, whether the account exists, and the fingerprint ID with its state (Waiting for finger, Finger enrolled, Linked). **Approve** and **Reject** (with a short reason, not shown to the applicant) appear while it is waiting. After approval, **Create account**, then **Link fingerprint now** if needed.

**Limits today**
- Only member invitations are supported in the form. Trainer sign-up is handled by the owner another way.
- An email is required, because the password-setup link is sent by email. Supabase's built-in email sender allows very few emails, so creating many accounts quickly can hit its limit.
- Approving does not create the account by itself: that is a second button on purpose.
- The server functions that approve, reject and create accounts were written earlier and have not been through the safety review the spec asks for.

## Client changes, 13 Dec 2026

- **markr. branding**: the markr. wordmark (`public/icons/markr/markr-wordmark.png`, cut out of `image.png`) sits at the top right of every signed-in screen.
- **Invitations**: when a link turns from Waiting to Used, the row shows **Approve <name>**. It opens the approval page. The list refreshes by itself when a sign-up comes in.
- **One-screen approval** (`/owner/registrations/:id`, `/reception/registrations/:id`): their details (with gender and address), approve with plan and payment or reject, then fingerprint and account status, then the welcome card. Only the owner can approve trainers.
- **Gender and address**: asked on the member sign-up form. They are copied to the profile when the account is made (trigger `copy_registration_gender_address_after_link`). The member edits them on Profile; owner and front desk edit them in Edit details (`set_my_gender_address`, `staff_set_member_gender_address`).
- **Welcome member card**: shows name, gender, registered on, plan, validity, address, the gym logo and the markr. wordmark. **Send on WhatsApp** opens the phone's share sheet with the picture and a welcome text. On a PC it downloads the picture and opens the member's WhatsApp chat with the text. It is on the approval page and behind **Welcome card** on a member's page.
- **Pay slip** (`/reception/pay`, `/trainer/pay`): shows a trainer's or receptionist's own month, with the same figures as the owner's Team page and a day list, plus **Download PDF**. `my_pay_slip` and `my_staff_days` only ever answer for the signed-in person.
- **markr. chat PDF**: the PDF button in the chat header turns the last answer (summary and record tables) into a PDF. The footer says "Generated using markr. Intelligence". Phones share it; PCs download it.

## Hardware device API (fingerprint entry device)

**The flow:** fingerprint reader, then an ESP32, which sends one HTTPS request per tap with the person's ID on the device. The **first tap is their IN, the next tap is their OUT**; the server works that out, so the device never has to say which. No fingerprint data is sent or stored.

**Set up (done by the owner in the app):** Owner > More > Attendance and devices > Devices. Register the device to get its secret (shown once), then link each fingerprint ID on the device to a member (or trainer).

**Send a tap**
```
POST https://<project>.supabase.co/functions/v1/hardware-attendance-events
Headers:  x-device-id: <device ID>      x-device-secret: <secret>      content-type: application/json
Body:     { "user_id": "12" }
```
That is all that is required. Optional extras:

| Field | Use |
|---|---|
| `timestamp` | When the tap happened: ISO 8601 with a time zone, or Unix seconds. Omit it and the server time is used. Send it if the ESP32 has the time, and when taps are saved while offline, so a re-sent tap is recognised as the same tap. |
| `event_type` | `"ENTRY"` or `"EXIT"` to force a direction instead of letting the server decide. |
| `event_id`, `sequence_number` | Your own tap UUID and counter, if the device keeps them. Not needed. |

`device_member_identifier` and `device_timestamp` are accepted as other names for `user_id` and `timestamp`.

**What the server does on each tap**
- Logs the tap first, so nothing is lost, even a rejected one.
- A person with no open visit gets an IN and an open visit; a person with an open visit gets an OUT that fills in the OUT time and the duration.
- A second tap by the same person within 10 seconds is ignored (accidental double tap).
- **Members are signed out automatically 12 hours after they entered** if they never tapped out. The visit is closed at exactly 12 hours and marked as auto-closed. This runs every 5 minutes, and on every tap and heartbeat.
- **Trainers are exempt.** They are recorded as present, never auto-signed-out, and not counted in the gym's "inside now" number. Members see only how many trainers are here, never who.
- The "inside now" count only counts members and never goes below zero.

| Answer | Meaning | What the device should do |
|---|---|---|
| `200` `{"ok":true,"status":"PROCESSED","event_type":"ENTRY"}` | Recorded (`ENTRY` = IN, `EXIT` = OUT) | Done |
| `200` `{"ok":true,"duplicate":true,...}` | This tap was already received | Done |
| `200` `{"ok":true,"status":"REJECTED","reason":"..."}` | Logged but not used: `unknown_member_identifier`, `too_soon`, `not_an_active_member_or_trainer`, `already_inside`, `no_active_session`, `exit_before_entry` | Do not retry |
| `400` | A field is invalid (the answer lists which) | Fix the payload |
| `401` | Wrong device ID or secret | Check the settings |
| `403` | Device is disabled | Contact the owner |
| `409` | That `sequence_number` was already used by a different tap | Use a new number |
| `422` | Timestamp more than 5 minutes in the future or older than 7 days | Fix the device clock |
| `500` | Server error | Retry later with the same `timestamp` |

Taps are processed in the order they arrive, not by their timestamp. **Heartbeat (optional):** `POST .../hardware-device-heartbeat` with the same two headers; it updates the device's last-seen time.

**Guide for the device developer:** `hardware/README.md` (plain language, with a test checklist). Send it to whoever programs the ESP32.

**Mock device for demos:** `scripts/esp32-mock.mjs` behaves like the ESP32. Register a device in the app, then run
```
DEVICE_ID=gym-door-1 DEVICE_SECRET=<secret> node scripts/esp32-mock.mjs
```
Type a fingerprint ID and press Enter for one tap. Other commands: `tap <id>`, `demo <id> <id>`, `old-entry <id> --hours 13` (shows the 12-hour auto-exit) and `heartbeat`. It reads the project address from `.env.local`. `hardware/esp32_example.ino` is an **untested** sketch of the ESP32 side.

**Status:** tested end to end against the live server with the mock (IN, double tap ignored, OUT, unknown fingerprint, resent tap, heartbeat, wrong secret, bad field, and a 13-hour-old visit auto-closed at 12 hours). The trainer rules were tested in the database, not through the mock. Not yet tried with the real device. Devices are identified by a secret compared as a hash; there is no request signing and no rate limit yet.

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
| `/register/:token` | The new-member form, opened from an invitation link or QR code |
| `/forgot-password` | Request a password reset email |
| `/reset-password` | Set a new password from the emailed link |
| `/no-access` | Shown to signed-in users with no active role |
| any other path | Shows a **404 "Page not found"** screen with a Go to the home page button and a Go back link |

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
| `/member/attendance` | Your visits with IN and OUT times |
| `/member/workouts` | Workouts your trainer sent; confirm or dispute |
| `/member/chat`, `/member/community` | "Not available yet" |

### Other roles

| Route | Role | Current state |
|---|---|---|
| `/trainer/*` | TRAINER | Placeholder: change password and Log out |
| `/reception/*` | RECEPTIONIST | Placeholder: change password and Log out |

### Owner (requires an active OWNER role)

| Route | Screen |
|---|---|
| `/owner` | Redirects to `/owner/dashboard` |
| `/owner/dashboard` | Overview of the whole gym |
| `/owner/members` | Members with visit stats, sorting and filters |
| `/owner/members/:id` | One member: sell or renew, freeze, cancel, payments and refunds, days they come, weekly calendar of visits |
| `/owner/trainers` | Trainers: clients, renewals, revenue, fees and your cut |
| `/owner/notifications` | The owner's own notifications |
| `/owner/payments` | Transactions, new vs renewed vs churned members, repairs, net, CSV export |
| `/owner/complaints` | Every complaint, with who sent it |
| `/owner/complaints/:id` | One complaint, its messages, and a reply box |
| `/owner/attendance` | Visits, fingerprint log and devices |
| `/owner/more` | Menu plus Log out |
| `/owner/team` | Staff accounts and roles |
| `/owner/invitations` | Create invitation links and QR codes for new members |
| `/owner/registrations` | Review registration requests, create accounts, link fingerprints |
| `/owner/equipment` | Equipment tiles and open issues |
| `/owner/equipment/:id` | What the equipment is for, its issues and repair costs |
| `/owner/equipment/:id/edit` | Edit equipment |
| `/owner/equipment/new` | Add equipment |
| `/owner/equipment/:id` | Edit one piece of equipment |
| `/owner/plans` | All membership plans, including inactive ones |
| `/owner/plans/new` | Create a plan |
| `/owner/plans/:id` | Edit one plan |
| `/owner/public-profile` | Edit what the public home page shows |
| `/owner/settings` | Gym capacity, time zone, currency |
| `/owner/account` | Change password |

If a screen crashes while loading, the app shows a friendly "Something went wrong" page with a Reload button instead of a technical error (developers still see the message in development). A signed-out visitor who opens a protected route goes to `/login`. A signed-in user who opens another role's area is sent to their own.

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

### PC layout (screens 1024px wide and up)
Phones keep the bottom tab bar. On PC the bottom bar is replaced by a left icon rail (`SideNav`). It is always a slim 72px strip of icons and opens to 244px with labels **only while the pointer is over it** (not on keyboard focus). The bottom button, **More**, opens a menu with the pages that live behind More on the phone, plus Log out. Member rail: Home, Plan, Busy, Workouts, Attendance, Notifications (orange dot when unread). Owner rail: Overview, Members, Payments, Complaints, Attendance, Invitations. Pages are wider (member 6xl, owner 7xl), home and overview tiles go four across, and lists of cards sit in two columns.

### Lists, controls and motion
Every drop-down choice (plan, payment method, freeze length, trainer, client, status, link length and so on) uses the app's own menu, not the browser's white pop-up: a rounded black panel with the chosen option in orange. It opens above everything else, flips upward near the bottom of the screen, and works with the keyboard (arrow keys, Enter, Escape).
Every list is one card in the notifications style: header with title, small icon actions and tabs with counts, then rows with an initials avatar, a line of name, action and target, the date on the left and the time ago on the right, and any message in a shaded block. Dropdown lists have 48px options and open with a 200ms eased fade; form fields have 16px side padding and ease their border on hover and focus; toast dismiss buttons are 48px.

### Type and tiles
- Headings stay in the heavy grotesque. **Numbers and status text** (counts, times, durations, Active / Paid / Recorded tags, level names) use the dot-matrix font through the `--font-dot` token. Small labels ("In the gym now", "Coming today?") use the regular font in extra bold.
- Every dashboard tile shares a minimum height (`.tile`, `.tile-hero`), taller on PC, so tiles in a row always match. Tile figures use one scale (about 72px on phones, 60px on PC). On phones the arrival time stacks hours over minutes so it can be large.

### Member tab bar (bottom of every member screen, phones)
Home, Plan, Busy, Train and More. The active tab is highlighted. **Train** opens the workouts your trainer has sent (see Workouts below).

### Member Home (`/member/dashboard`)
The title reads **Hi** and your first name (or the first part of your email if there is no name).
- **"You're in the gym" pop-up:** the moment you tap in at the door, a green message drops from the top of the app on any member screen ("You're in the gym, checked in at 6:12 pm"). When you tap out you get "You left the gym" with how long you stayed. It disappears after a few seconds or when you tap the X.
- **"You're in the gym" banner:** a green card at the top that appears the moment you tap in at the door and disappears when you tap out. It shows your check-in time and how long you have been in, and updates by itself.
- **Membership card:** shows your current plan. For an active plan it shows days left (the end date counts as a day) and the end date. It also handles Frozen, Starts soon, Awaiting payment, Expired and Cancelled. With no membership it says "No membership yet. Ask at the front desk."
- **In the gym now:** the live number of people inside. It updates by itself when the count changes. It shows only a number, never who is there. Once the owner has set the gym's capacity the whole tile takes the level's color (green Quiet, yellow Moderate, orange Busy, red Full) and shows the level name and a 4-step meter, so it still reads without color. Until then it shows the count only.
- **Coming today? (orange card):** see Arrival vote below.
- **Upcoming sessions:** a box listing the training sessions your trainer has booked for you (date and time, length, "in 2 days"); "No sessions booked" when there are none. A booking, a move and a cancellation each send you a notification.
- **Notifications:** there is no row on Home any more; the bell (top right on phones, the rail on PC) opens them and shows the unread count.

### Arrival vote
One vote per member per day, in Indian time.
- No vote yet: pick a time from the dropdown (every half hour, defaults to the next full hour) and press **I'm coming** to save it.
- Vote saved: the card shows the time. **Change** lets you pick a new time and save again. **Cancel** marks today's vote cancelled; you can plan again afterwards.
- If saving fails it says "Couldn't save. Try again."

### Plan (`/member/membership`)
- Membership card, a reminder that renewing or freezing is done at the front desk, and a list of your payments (amount, method, date, and Paid / Pending / Failed). You cannot pay, renew or freeze in the app.

### Busy (`/member/occupancy`)
- Live count (with how many trainers are here), the arrival vote, an **Expected today** list (how many members plan to arrive in each hour; counts only, no names), plus a placeholder where busy-time history will appear once attendance data exists.

### My trainer (`/member/trainer`)
- Shows your assigned trainer's name, experience, bio and specializations. If none is assigned it says so and points you to the front desk.

### Complaints (`/member/complaints`)
- Lists your own complaints, newest first, with a status (Received, Under review, In progress, Resolved, Not accepted). The **+** button opens the new-complaint form. Tap a complaint to open it.
- **New complaint:** choose what it is about (Equipment, Facility, Trainer, Staff, Management, Other), a title (3 to 100 characters) and what happened (10 to 2000 characters). A checkbox asks the owner to share it with other members after reviewing it; left unticked, the complaint stays private. **Send complaint** saves it as "Received" and opens it. You cannot publish a complaint to the community yourself.
- **Complaint page:** the details, whether it is private, waiting for review or shared, and the message thread. **Send** adds your message. Names of other people are not shown, so on your own complaint anyone else is labelled "Gym team".
- Voting on complaints and the community feed come with the Community screen.

### Attendance (`/member/attendance`)
- A card with **All visits / This month** tabs (with counts). Your visits, newest first: date, IN time, OUT time, how long you stayed (large, dot font) and how long ago. A visit still in progress shows "Inside now". If you did not tap out, the visit is closed automatically after 12 hours and says so. It refreshes every 15 seconds and with pull-down.

### Notifications (`/member/notifications`)
- A card with **All / Unread** tabs (with counts). Newest first, dashed dividers, date and "2 hours ago" on each row, the message in a shaded block. Unread items are bold with a green dot.
- **Mark read:** marks that notification as read. New notifications appear without reloading.

### Profile (`/member/profile`)
- Shows your name, email and phone (read-only; changes go through the front desk).
- **Change password:** current password, new password (12+ characters), confirm. The server enforces its strength rules and shows its own message if the password is refused. **Forgot it? Email me a reset link** sends a reset email instead.
- **Log out:** signs out and clears all locally cached account data.

### More (`/member/more`)
- Links to Notifications, Attendance, My trainer, Chat, Community, Complaints and Profile, plus **Log out**.

### Owner screens
Owners log in on the same `/login` page and land on `/owner/dashboard`. The bottom bar is icon-only: Overview, Members, Payments, Complaints, More. The owner can act on complaints (reply, change status, approve or decline sharing, delete), set the gym capacity, manage plans and equipment, change equipment issue status, and edit the public profile. Members, payments, team and registrations are view-only for now.
- **Overview** (laid out like the owner sketch in `design/`): the level-colored **In the gym now** tile; **Revenue** with a Daily / Weekly / Monthly / Yearly dropdown at the top right of the tile; **Active members** with how many are new this month; a **Busy hours** chart (average people in the gym at each hour over the last 30 days, capacity as a dashed line); an **Equipment** tile with an alert when issues are open; open complaints; and an **Ask markr. about your gym** tile that opens the owner chat (see Ask markr. below). Below are smaller numbers (planning to come today, members, memberships ending soon, registrations to review, revenue over 30 days, active plans) and the five latest complaints. **Revenue is net of equipment costs:** repair costs on issues and the costs entered on each equipment page come off it, and the note under the figure shows collected and equipment costs. Every tile shares one layout (label, figure, fixed-height footer) so the numbers line up. A tile shows n/a if its number could not be loaded.
- **Members:** the whole gym's **average visit** length and visits per day, then every member with visits, days visited, total workout time and their plan. A period dropdown (7, 30, 90 days) and a **Sort by** dropdown (most workout time, most visits, last visit, name) apply, and tabs filter to **Several visits a day** or **Inside now**. Tap a member for their page: days visited, visits, which weekdays they come (a bar per weekday over 90 days), and a **weekly calendar** (Monday to Sunday columns, a block for each visit at its time of day, x2 when there are several in a day, Earlier / Later to change week) with that week's visits listed below.
- **Payments:** a weekly/monthly dropdown drives **Revenue, Equipment costs and Net** tiles. Two tabs: **Transactions** (amount, who, method, date, status) and **Members** (per week or month: new members, renewals, memberships ended, not renewed and the churn rate). Each tab has **Export CSV**, built in the browser, nothing is uploaded.
- **Complaints:** all complaints with category, whether private, asked-to-share or shared, who sent it and the date. Opening one shows the full text and the message thread. **Send reply** adds a message the member can read. A **Manage** box lets the owner pick a status (Received, Under review, In progress, Resolved, Not accepted) and press **Update status**; the member gets a notification, and Resolved records the date. If the member asked to share the complaint, **Share with members** makes it visible to every member and **Keep private** declines; the member is notified either way. **Delete complaint** removes the complaint and all its messages for good. It asks "Delete this complaint for good?" first and the member is not told. Only owners can do any of this, the database checks the role itself, and every change is written to the audit log (a deletion records the title, status, who sent it and how many messages, but not the text).
- **Plans:** the **+** button creates a plan (name, days, price in rupees, optional description, an Active tick). Tap a plan to edit it. Inactive plans disappear from the public Plans page. Memberships already sold keep their original price and length. Plans cannot be deleted, only made inactive.
- **Equipment:** tiles (name, category, status, a count when issues are open). The **+** button adds an item. Tap a tile for its page: **What it is for** (the description), status, total repair spend, and every issue with a status picker (Open, In progress, Resolved, Closed). Every issue has a **Repair cost** box (any status) that the owner can type into and change later. Below the issues, a **Costs** section lists everything else the owner spent on this equipment (type: Maintenance, Repair, Parts, Purchase, Other; amount; date; note). **Add cost** opens a form; each entry has **Edit** and **Delete** (Delete asks once more). The **Spent** tile adds issue repair costs and these entries. All of it comes off revenue everywhere, and every change is written to the audit log. **Edit** opens the edit form. There are 8 dummy items in the database for now (listed in TODO.md).
- **Trainers:** per trainer (last 30 / 90 days or a year): clients, clients with a plan, renewed, lapsed, visits, visits per client, membership revenue from their clients, personal-training fees per month, and **your share and the trainer's share**. The owner sets **your cut (%)** per trainer and each client's monthly fee, can add a client (choose a member and a fee) or end one. Nothing shows until trainer accounts exist.
- **Public profile:** edit the gym name, about text, address, city, state, postal code, phone, email and website that visitors see. **Save** updates the public pages straight away.
- **Attendance and devices** (More > Attendance and devices, or tap "In the gym now" or "Planning to come today" on the Overview): shows the live inside-now count, how many trainers are here, and four views that refresh by themselves every few seconds.
  - **Expected today:** the forecast. How many members said they plan to come today, the busiest hour, and one row per hour with the number planned and **about what percent of the gym's capacity** that is, with a bar. Trainers carry a Trainer tag, and a visit closed after 12 hours without a tap-out says so.
  - **Fingerprint log:** every tap the device sent, as IN or OUT, with the device time, which device, the fingerprint ID and the person it belongs to. Taps that could not be used are listed too, marked Rejected with the reason.
  - **Devices:** register a device (the owner gets a secret shown **once**, with a Copy button), see each device's last-seen time and last event number, link a fingerprint ID to a member or trainer (and remove a link).
- **More:** Attendance and devices, Team, Invitations, Registrations, Equipment and issues, Membership plans, Gym settings, Public profile, Account and password, and **Log out**.
- **Gym settings:** shows capacity, time zone and currency. The **capacity** box (1 to 10,000) with **Set capacity** or **Update capacity** saves it; this also creates the settings row the first time. Once set, members see a busy level (Quiet, Moderate, Busy, Full). If it has never been set, the screen says so. Time zone and currency are display only.
- **Account:** the change-password form.

### Ask markr. (markr. Intelligence, owner only)
A chat on every owner screen: the round button on a phone, **Ask markr.** on a PC, or the tile on Overview. It also has **Show me how** guides.

- **What it answers:** questions in your own words (English or Hinglish) about the gym's records (members, plans, dues, payments, expenses, visits, trainers, staff and pay, complaints, equipment, registrations, holidays and more) and about where things are in the app.
- **Follow-ups:** earlier questions from the open chat are used, so "when does his plan end?" works. If a name fits more than one person, tap the right one.
- **Read-only, owner only:** it cannot add, change, send or delete anything. 60 questions a day.
- **Refusals:** anything outside the gym is refused, and so are attempts to change its rules or get passwords or keys. If it cannot tell, it says it does not know.
- **Private:** health notes are shown to you but never sent to the AI. Phone numbers and emails held in the records are removed before anything goes to it. Weight, measurements, goals, food, workouts, personal records, home addresses and private chats are not available to it.
- **Records:** every answer from the records shows them under the reply, so you can check it. Lists can be sent on WhatsApp or saved as a PDF.
- **Without the AI:** if the AI is down, simple word matching answers the common questions.

### Reception (`/reception`, requires an active RECEPTIONIST role)
Phones get an icon-only bottom bar (Desk, Members, Registrations, Payments, More); PC gets the left rail. A receptionist who logs in lands on the Desk.
- **Desk:** live count of people in the gym, memberships ending in the next 7 days, and new-member requests to review. Below are an **Inside now** list (who checked in and when) and the members whose plan ends in 7 days; tap anyone to open them. Any unknown address under `/reception` or `/trainer` goes back to the desk or trainer home.
- **Members:** the **+** button (New member) makes a registration link and QR code for a new member. Search by name, email or phone, sort by name, ending soonest or plan status, and filter with tabs and counts: All, Ending soon (within 7 days), Expired, No plan, Inside. Each row shows their plan status (Active, Frozen, Starts soon, Expired, No plan) and a note if they are in the gym.
- **A member's page:** **Sell or renew** (choose a plan, optional discount, payment method, reference or UTR, note; shows the amount to collect; **Record payment** saves the payment and starts the membership in one step, and the member gets a notification; a renewal starts the day after the current plan ends). **Memberships** list with **Freeze** (3 to 30 days), **Resume now** and **Cancel membership** (asks for a reason and warns it cannot be undone). **Payments** list with **Refund** (amount and reason; the owner has to confirm it before it counts, and a refund can never exceed what was paid).
- **Trainer** (on a member's page, for the receptionist and the owner): who the member trains with, with **End** (asks again), and **Assign a trainer**: choose a trainer (shows how many clients each has), an optional monthly personal-training fee, then **Assign trainer**. A member can have more than one trainer, never the same one twice. The member is notified.
- **Registrations:** the same review screen the owner uses.
- **Payments:** money taken, by payment method, for Today, the last 7 days or the last 30 days, with refunds taken off. Below it, a **Latest payments** list (who paid, amount, method, status); tap one to open that member.
- **More:** change password and log out. **Notifications:** the receptionist's own inbox.
- The owner has the same sell, renew, freeze, cancel and refund tools on a member's page, and is the one who confirms or declines refunds there.

### Workouts (member, `/member/workouts`)
Workouts your trainer has sent, newest first: title, date, the exercises (sets x reps, kilograms) and the trainer's notes. **I did this** confirms the session; **Not right** asks what was different (at least 3 characters) and sends it as a dispute. Once you answer it shows Confirmed or Disputed. Drafts are never visible to you.

### Trainer (`/trainer`, requires an active TRAINER role)
Phones get an icon-only bottom bar (Home, Clients, Workouts, Schedule, More); PC gets the left rail. A trainer who logs in lands on Home.
- **Home:** counts of active clients, sessions booked today and drafts not sent yet, plus today's sessions.
- **Clients:** your active clients with their plan status and when they last visited. The owner or front desk assigns clients (and the owner sets each client's monthly fee and your cut).
- **Workouts:** the **+** button opens **New workout**: choose a client, a title, a date and time, add exercises (name, sets, reps, kilograms) and optional notes, then **Save draft** or **Send to client**. A draft shows **Send to client** in the list; once sent, the exercises are locked and the status reads Waiting for client, then Confirmed or Disputed (with the client's comment).
- **Schedule:** **Book a session** (client, start, 30 to 90 minutes), then a list of upcoming and recent sessions with **Done**, **No show** and **Cancel**.
- **More:** change password and log out. **Notifications:** the trainer's own inbox.
- Not built yet for trainers: certificates upload, performance targets view, AI workout plans, chat.


## Cross-cutting behaviour

- **Gestures (member and public screens):** swipe **left** to go back one step (it never leaves the app, and is ignored over inputs and sideways-scrolling lists); pull **down** from the top of a screen to refresh the data on it. Swipe right does nothing.
- **Navigation bar:** icon-only (Home, Plan, Busy, Train, More); the selected one is filled. Each icon has a hidden name for screen readers.
- **Loading screens:** each screen draws its own outline while data loads (placeholders sized like the real content, with a slow light sweep; still when reduced motion is on). The sign-in check and opening a link show a spinner.
- **Icons:** one icon set (Phosphor) in one weight. Menu rows have a leading icon and a chevron, empty states have a small tray icon, and the public home tiles have an icon each. There is no Back button: swipe left to go back.
- **Offline banner:** a bar at the top says "You are offline. Changes can't be saved until you reconnect." whenever the phone has no connection.
- **Installable app (PWA):** a web app manifest and service worker are set up and the app shell is cached. Sign-in and data requests are never cached by the service worker. There is no in-app "Install" button or "update available" message yet.
- **Logout and account switching:** all cached account data is cleared.
- **Time and money:** dates use Asia/Kolkata; amounts are shown in rupees.
- **Privacy:** the live count never reveals who is in the gym.
- **Design:** dark, mobile-first, 48px touch targets. Colors, fonts and radii live in one file, `src/styles/tokens.css`, so the look can be changed in one place. A light theme is defined but there is no theme switch yet.

## How data is accessed
Everything goes straight to Supabase from the browser using the publishable key. Three small read-only database functions (gym capacity, my trainer, expected arrivals) give members just the safe slice of data they need; their SQL is in `supabase/migrations/`. What a person can see or change is enforced by database row level security, not by the app screens. Live updates (occupancy, notifications) use Supabase Realtime.

## Known limits today
- Until the owner sets the gym capacity (Owner > More > Gym settings), members see a head count but no busy level.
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
- Reception area: the whole front-desk workflow.
- Owner area, the rest of the write side: record payments and create, renew or freeze memberships, invite and approve registrations, manage staff, analytics.
- Attendance: staff manual corrections, a rate limit on the device endpoint, a reconcile job, the busy-time chart, and trying it with the real device.
- Push notifications.
- AI features: workout plan generation, owner analysis, complaint summaries.
- Final testing and hardening: role-by-role access tests, offline behaviour, deployment.
