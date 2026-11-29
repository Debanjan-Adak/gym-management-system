# The gym system: every part, every outcome

This guide lists every part of the system, every message the door can send, every reply it can get, and what happens in each case. It uses plain words and real-life examples.

Written 2026-11-29. **Checked line by line against the live system** (`gym-management-dev`): the 4 door programs as deployed, the database functions they call, the triggers, the timed jobs, the staff functions, and Approve / Retry account. The example people and numbers are made up.

Other docs: `docs/sys_des.md` (overview), `docs/alt.md` (proposed changes), `hardware/README.md` (for the person who programs the door).

---

## Contents

1. [Think of it like a gym front desk](#1-think-of-it-like-a-gym-front-desk)
2. [Every device and part](#2-every-device-and-part)
3. [What a table is](#3-what-a-table-is)
4. [The tables, one by one, with pictures](#4-the-tables-one-by-one-with-pictures)
5. [How the tables connect](#5-how-the-tables-connect)
6. [Life stages (state diagrams)](#6-life-stages-state-diagrams)
7. [How fingerprint numbers are given out](#7-how-fingerprint-numbers-are-given-out)
8. [The door's 6 messages](#8-the-doors-6-messages)
9. [Replies every message can get](#9-replies-every-message-can-get)
10. [Message 1: download the list](#10-message-1-download-the-list)
11. [Message 2: "who is next?"](#11-message-2-who-is-next)
12. [Message 3: "finger saved" (ACK)](#12-message-3-finger-saved-ack)
13. [Message 4: "cancel"](#13-message-4-cancel)
14. [Message 5: a tap](#14-message-5-a-tap)
15. [Message 6: heartbeat](#15-message-6-heartbeat)
16. [Things that go wrong at the door itself](#16-things-that-go-wrong-at-the-door-itself)
17. [Outcomes on the staff side (app)](#17-outcomes-on-the-staff-side-app)
18. [Things that run by themselves](#18-things-that-run-by-themselves)
19. [Real-life scenarios](#19-real-life-scenarios)
20. [Known gaps found while checking](#20-known-gaps-found-while-checking)
21. [Quick lookup: every code](#21-quick-lookup-every-code)

---

## 1. Think of it like a gym front desk

Before computers, a gym ran on paper. Our system copies that, one paper item at a time.

| On paper | In our system |
|---|---|
| The **members book**: one page per person | `profiles` table |
| A **badge** on the page: "Member", "Trainer", "Owner" | `user_roles` table |
| The **sign-up forms** in a tray | `registration_requests` table |
| The **waiting line** for a locker key | `fingerprint_enrollment_queue` table |
| The **locker key board**: "key 27 = Mukesh" | `member_device_mappings` table |
| The **guard at the door** | the fingerprint door (sensor + ESP32) |
| The **guard's notebook**: everyone who walked up, even those turned away | `attendance_events` table |
| The **visits book**: "Priya, in 18:00, out 19:10" | `attendance_sessions` table |
| The **"people inside" counter** on the wall | `occupancy_state` table |
| The **receipt book** | `payments` table |

**The key idea:** the door only knows **numbers**, like locker keys. The server keeps the key board that says which number belongs to which person. If the board has no entry for a number, the server does not know that person.

```
   finger          door              key board              person
  ┌──────┐      ┌────────┐        ┌────────────┐         ┌─────────┐
  │ (*)  │ ───► │ "27"   │ ─────► │ 27 = Mukesh│ ──────► │ Mukesh  │   accepted
  └──────┘      └────────┘        └────────────┘         └─────────┘
                                   member_device_mappings

  ┌──────┐      ┌────────┐        ┌────────────┐
  │ (*)  │ ───► │ "41"   │ ─────► │ 41 = ???   │ ──────► REFUSED: unknown_member_identifier
  └──────┘      └────────┘        └────────────┘
```

---

## 2. Every device and part

```
 ┌─────────────────────────────── AT THE GYM DOOR ──────────────────────────────┐
 │                                                                              │
 │   ┌──────────────┐   wires    ┌──────────────┐   wires   ┌───────────────┐   │
 │   │ Fingerprint  │ ─────────► │    ESP32     │ ────────► │ Relay + lock  │   │
 │   │ sensor       │            │ (small board │           │ (optional)    │   │
 │   │ R307 / R503  │            │  with Wi-Fi) │           └───────────────┘   │
 │   │ / AS608      │            │              │ ────────► ┌───────────────┐   │
 │   └──────────────┘            │              │           │ Screen: LCD   │   │
 │   ┌──────────────┐            │              │           │ or OLED       │   │
 │   │ REGISTER     │ ─────────► │              │           │ (optional)    │   │
 │   │ button       │            └──────┬───────┘           └───────────────┘   │
 │   └──────────────┘                   │            5 V 2 A power supply       │
 └──────────────────────────────────────┼───────────────────────────────────────┘
                                        │ Wi-Fi ► internet (HTTPS)
                                        ▼
 ┌──────────────────────────────── ONLINE ─────────────────────────────────────┐
 │  Supabase: 4 door programs ► database ► live updates ► timed jobs            │
 └───────────────────────────────────────▲─────────────────────────────────────┘
                                        │ internet (HTTPS)
 ┌──────────────────────────── PHONES AND PCs ─────────────────────────────────┐
 │  The app: members, trainers, front desk, owner                               │
 └─────────────────────────────────────────────────────────────────────────────┘
```

| Part | What it does | What it knows |
|---|---|---|
| **Fingerprint sensor** | Reads a finger, compares it with saved fingers, says "this is number 27" | Saved fingers, each under a number. **Fingers never leave the sensor.** |
| **ESP32** | The door's brain. Talks to the sensor and to the internet | Its id (`door-1`), its secret, a small list: number, name, status letter |
| **REGISTER button** | Staff press it to add a new finger | Nothing |
| **Relay + lock** (optional) | Opens the door | Nothing |
| **Screen** (optional) | Shows "Welcome Priya", "Expired", and so on | Nothing |
| **Power supply** | 5 V 2 A. The lock needs its own supply. | Nothing |
| **Supabase** | The online server: database, logins, door programs, live updates, timed jobs | Everything except fingers |
| **The app** | Website on phones and PCs, installable | Only what the logged-in person may see |

The 4 door programs on the server:

| Program | Used for |
|---|---|
| `hardware-members` | Message 1: download the list |
| `hardware-enrollment` | Messages 2, 3, 4: who is next, finger saved, cancel |
| `hardware-attendance-events` | Message 5: a tap |
| `hardware-device-heartbeat` | Message 6: "I am on" |

---

## 3. What a table is

A table is **one Excel sheet**.

- Each **row** is one thing: one person, one tap, one visit.
- Each **column** is one fact about it: name, time, status.
- Every row has an **`id`**: a long random code, like a barcode. Example: `17dce257-86ea-48b5-a7d3-73a5798daee1`. Below it is shortened to `17dc…`.
- To point at a row in another sheet, a table stores that row's `id`. Like writing "see page 17" in a book.

```
 profiles (sheet)                         user_roles (sheet)
 ┌────────┬─────────────┬──────────┐      ┌────────┬──────────┬─────────┬────────┐
 │ id     │ full_name   │ phone    │      │ id     │ user_id  │ role    │ status │
 ├────────┼─────────────┼──────────┤      ├────────┼──────────┼─────────┼────────┤
 │ 17dc…  │ Priya Shah  │ +9198…   │ ◄────┤ r1     │ 17dc…    │ MEMBER  │ ACTIVE │
 │ 9a01…  │ Ravi Kumar  │ +9198…   │ ◄────┤ r2     │ 9a01…    │ TRAINER │ ACTIVE │
 └────────┴─────────────┴──────────┘      └────────┴──────────┴─────────┴────────┘
                                             "user_id 17dc…" means "Priya's page"
```

| Word | Meaning |
|---|---|
| `id` | The row's barcode |
| `..._id` column | "Points to a row in another table" |
| `..._at` column | A date and time. `created_at` = when the row was made |
| `is_...` column | Yes or no. `is_active` = in use |
| `status` column | Which stage the row is at, from a fixed list |
| empty (null) | Nothing written yet |

---

## 4. The tables, one by one, with pictures

All examples follow one person, **Priya Shah**. Her login id is `17dc…`. Her fingerprint number is `42`.

### 4.1 `auth.users`: the login list

Supabase's own list. Never edited by hand. **Its `id` becomes the person's id everywhere.**

| id | email | password |
|---|---|---|
| 17dc… | priya@mail.com | (scrambled, never readable) |

**Rule: one login per email.**

### 4.2 `profiles`: the members book

One row per person. Made automatically when a login is made.

| Column | Example | Meaning |
|---|---|---|
| `id` | 17dc… | Same as the login id |
| `full_name` | Priya Shah | Name |
| `email` | priya@mail.com | Email |
| `phone` | +919830012345 | Phone |
| `date_of_birth` | 1999-04-12 | Birthday (copied from the form when the login is attached) |
| `avatar_path` | (photo location) | Photo |
| `share_transformation` | false | Privacy switch for progress results |
| `created_at`, `updated_at` | times | Made / last changed |

### 4.3 `user_roles`: the badges

One row per badge. A person can have several.

| user_id | role | status | assigned_by |
|---|---|---|---|
| 17dc… (Priya) | `MEMBER` | `ACTIVE` | (desk person) |

- `role`: `OWNER`, `RECEPTIONIST`, `TRAINER`, `MEMBER`.
- `status`: `ACTIVE` or `SUSPENDED` (badge taken away for now).
- **For the door, only `MEMBER` and `TRAINER` badges count.** An owner or receptionist with no member/trainer badge is refused at the door.

### 4.4 `registration_invitations`: invite links

| Column | Example | Meaning |
|---|---|---|
| `token_hash` | (scrambled) | The link's secret part, scrambled. The real link is shown once only. |
| `registration_type` | `MEMBER` | `MEMBER` or `TRAINER` |
| `status` | `ACTIVE` | `ACTIVE` = not used · `REDEEMED` = used · `REVOKED` = cancelled |
| `expires_at` | tomorrow 10:00 | Link works 15 minutes to 7 days |
| `created_by` | (desk person) | Who made it |
| `redeemed_at` | 10:05 | When the form was sent |
| `revoked_at`, `revoked_by` | (empty) | When cancelled, by whom |
| `intended_name`, `intended_phone`, `intended_email` | (empty) | Old columns. New links leave them empty. |

### 4.5 `registration_requests`: filled-in forms

| Column | Example | Meaning |
|---|---|---|
| `invitation_id` | (Priya's link) | Which link. **One form per link.** |
| `registration_type` | `MEMBER` | Copied from the link |
| `full_name` | Priya Shah | Required |
| `phone` | +919830012345 | **Required**: an Indian mobile, 10 digits starting 6 to 9 |
| `email` | priya@mail.com | Stored in small letters. The form allows it empty, but **no email = no login** (section 12). |
| `form_data` | {birthday…} | Everything else typed |
| `status` | `APPROVED` | `PENDING_REVIEW` → `APPROVED` or `REJECTED` |
| `rejection_reason` | (empty) | Required when rejected |
| `reviewed_by`, `reviewed_at` | (desk), 10:10 | Who decided, when |
| `provisioning_status` | `COMPLETED` | Making the login: `NOT_STARTED` → `IN_PROGRESS` → `COMPLETED` or `FAILED` |
| `auth_user_id` | 17dc… | The login for this form. **One login can be on one form only.** |

**Picture: the bug behind `unknown_member_identifier`.**

```
 registration_requests
 ┌───────────────────┬──────────────────┬─────────────────────┬──────────────┐
 │ full_name         │ email            │ provisioning_status │ auth_user_id │
 ├───────────────────┼──────────────────┼─────────────────────┼──────────────┤
 │ Dhritiman Roy     │ shared@mail.com  │ COMPLETED           │ 17dc…   ◄────┼── this login is taken
 │ TestMember1_ID41  │ shared@mail.com  │ IN_PROGRESS         │ (empty) ─────┼── wants 17dc… too: NOT ALLOWED
 └───────────────────┴──────────────────┴─────────────────────┴──────────────┘
```

Like two people trying to use one locker key. The second one is left without a key.

### 4.6 `fingerprint_enrollment_queue`: the waiting line

| Column | Example | Meaning |
|---|---|---|
| `registration_request_id` | (Priya's form) | Which form. Empty if staff added an existing member by hand. |
| `invitation_id` | (Priya's link) | Which link |
| `member_user_id` | (empty) | The login, once it exists |
| `display_name` | Priya Shah | Name for the door (up to 100 letters; the door gets the first 24) |
| `fingerprint_id` | 42 | Her number, 0 to 999 |
| `status` | `QUEUED` | See below |
| `claimed_by_device_id`, `claimed_at` | door-1, 10:12 | Which door took her, when |
| `queued_at`, `enrolled_at`, `linked_at`, `cancelled_at` | times | When each step happened |
| `created_by` | (desk person) | Who put her in line |

| status | Real-life meaning |
|---|---|
| `QUEUED` | Standing in line |
| `CLAIMED` | Called to a door. Held for 10 minutes. |
| `ENROLLED` | Finger saved, but **not on the key board yet**. Taps refused. |
| `CANCELLED` | Staff removed her from the line (the row stays, marked cancelled) |
| `LINKED` | Allowed value, but not used: a linked row is **deleted** |

### 4.7 `devices`: the doors

| Column | Example | Meaning |
|---|---|---|
| `device_identifier` | door-1 | The name the door sends in its headers |
| `device_name` | Main door | Friendly name |
| `credential_hash` | (scrambled) | The door's secret, scrambled |
| `status` | `ACTIVE` | `ACTIVE` · `INACTIVE` (switched off, can be switched on) · `REVOKED` (off for good) |
| `last_heartbeat_at` | 18:00 | Last time it talked to the server (any message) |
| `last_sequence_number` | 512 | Its highest tap counter |
| `created_by`, `created_at` | | Who added it, when |

### 4.8 `member_device_mappings`: the key board (most important)

| Column | Example | Meaning |
|---|---|---|
| `device_id` | door-1 | Which door |
| `device_member_identifier` | "42" | The number, as text. `"042"` and `"42"` count as the same. |
| `member_user_id` | 17dc… (Priya) | Who |
| `is_active` | true | true = in use |
| `created_by`, `created_at`, `revoked_at` | | Who linked, when; when unlinked |

Rules:
- One door + one number = one row (a new link on the same number replaces the old one).
- A number is **never given to two different people while active, across all doors**.
- One person **can** have several numbers (for example two fingers).

```
 member_device_mappings  (key board)
 ┌────────┬────────┬──────────────┬───────────┐
 │ door   │ number │ person       │ is_active │
 ├────────┼────────┼──────────────┼───────────┤
 │ door-1 │ 21     │ Dhritiman    │ true      │
 │ door-1 │ 25     │ Dhritiman    │ true      │   one person, two numbers: fine
 │ door-1 │ 27     │ Mukesh       │ true      │
 │ door-1 │ 42     │ Priya        │ true      │
 │        │ 41     │  (no row)    │           │   ◄── tap 41 = unknown_member_identifier
 └────────┴────────┴──────────────┴───────────┘
```

### 4.9 `attendance_events`: the guard's notebook

**Every tap that passes the first checks is written here, even refused ones.**

| Column | Example | Meaning |
|---|---|---|
| `event_id` | (code) | The tap's own code (section 14.2). Same code twice = same tap, counted once. |
| `device_id` | door-1 | Which door |
| `device_member_identifier` | "42" | Number tapped (leading zeros removed) |
| `member_user_id` | 17dc… | Who (empty if nobody matched) |
| `event_type` | `ENTRY` | `ENTRY` (in) or `EXIT` (out) |
| `sequence_number` | 513 | Tap counter (made by the server if the door does not send one) |
| `device_timestamp` | 18:00:05 | Door's clock time (server time if the door sent none) |
| `received_at` | 18:00:06 | When the server got it |
| `payload_hash` | (code) | Fingerprint of the message, for checks |
| `processing_status` | `PROCESSED` | `RECEIVED` → `PROCESSED` (accepted) or `REJECTED` |
| `rejection_reason` | (empty) | Why refused |

### 4.10 `attendance_sessions`: the visits book

One row = one visit.

| Column | Example | Meaning |
|---|---|---|
| `member_user_id` | 17dc… | Who |
| `entry_event_id`, `exit_event_id` | (taps) | Point to the notebook |
| `check_in`, `check_out` | 18:00, 19:10 | In, out |
| `status` | `COMPLETED` | `ACTIVE` = inside · `COMPLETED` = tapped out · `MANUALLY_CLOSED` = closed by the 12-hour rule or by staff |
| `manually_closed_by` | (empty) | Staff who closed it; empty = the system |

**Rule: one person can have only one `ACTIVE` visit.**

### 4.11 One-row tables (a sign on the wall)

| Table | Columns | Example |
|---|---|---|
| `occupancy_state` | `current_occupancy`, `updated_at`, `last_event_at` | 14 people inside |
| `gym_settings` | `max_capacity`, `timezone`, `currency_code` | 30, Asia/Kolkata, INR |
| `device_settings` | `enforce_membership_expiry`, `allow_multiple_entries`, `updated_by`, `updated_at` | false, true |

The owner's two door switches live in `device_settings`:
- `enforce_membership_expiry` = **Stop expired memberships at the door**. Not set = off.
- `allow_multiple_entries` = **More than one visit a day**. Sent to the door as `multi` (1 = on, 0 = off). Not set = on.

### 4.12 Door helper tables

| Table | What it is |
|---|---|
| `device_member_snapshot` | What each door was last told (number, name, letter). Used to work out `changes` and `removed`. |
| `fingerprint_reservations` | **Older** sign-up method: a number reserved when the form was opened. Still read, rarely used now. |
| `occupancy_history` | One row per hour: average, peak, lowest count, capacity. Filled only when capacity is set. Feeds the busy-hours chart. |
| `member_archive` | Archived members. Makes their door letter `b`. |
| `audit_logs` | A diary of important actions: linked, unlinked, recycled, cancelled, door switched off, and so on. |

### 4.13 Money tables

**`membership_plans`** (the menu)

| name | duration_days | price | is_active |
|---|---|---|---|
| Monthly | 30 | 1500 | true |

**`subscriptions`** (a plan someone bought)

| Column | Example |
|---|---|
| `member_user_id`, `plan_id` | Priya, Monthly |
| `plan_name_snapshot`, `duration_days_snapshot`, `price_at_purchase` | Monthly, 30, 1500 (copied on the day of sale) |
| `discount_amount`, `final_amount` | 0, 1500 |
| `start_date`, `end_date` | 2026-11-29, 2026-12-28 |
| `status` | `PENDING_PAYMENT` · `SCHEDULED` · `ACTIVE` · `FROZEN` · `EXPIRED` · `CANCELLED` |

**`payments`** (the receipt book)

| Column | Example |
|---|---|
| `member_user_id`, `subscription_id`, `invoice_id` | Priya, her Monthly |
| `amount`, `currency_code` | 1500, INR |
| `payment_method` | `CASH` · `UPI` · `CARD` · `BANK_TRANSFER` · `ONLINE_GATEWAY` · `OTHER` |
| `status` | `PENDING` · `SUCCESS` · `FAILED` |
| `provider_reference` | UPI reference (UTR) |
| `idempotency_key` | Stops a double press of "Record payment" saving twice |
| `recorded_by`, `paid_at`, `notes` | desk person, time, note |

---

## 5. How the tables connect

### 5.1 The whole map

```
                         ┌───────────────┐
                         │  auth.users   │  login
                         └──────┬────────┘
                                │ same id
                                ▼
 ┌──────────────┐        ┌───────────────┐        ┌──────────────────┐
 │ user_roles   │───────►│   profiles    │◄───────│ subscriptions    │──► membership_plans
 │ (badges)     │        │ (the person)  │        │ (plans bought)   │
 └──────────────┘        └──┬─────────┬──┘        └────────┬─────────┘
                            │         │                    ▼
                            │         │           ┌──────────────────┐
                            │         │           │ payments         │
                            │         ▼           └──────────────────┘
                            │  ┌─────────────────────────┐      ┌──────────┐
                            │  │ member_device_mappings  │─────►│ devices  │
                            │  │ (key board)             │      │ (doors)  │
                            │  └─────────────────────────┘      └────┬─────┘
                            ▼                                        │
                     ┌──────────────────────┐   ┌──────────────────┐ │
                     │ attendance_sessions  │◄──│ attendance_events│◄┘
                     │ (visits)             │   │ (every tap)      │
                     └──────────┬───────────┘   └──────────────────┘
                                ▼
                     ┌──────────────────────┐
                     │ occupancy_state      │  "14 inside"
                     └──────────────────────┘

 ┌───────────────────────────┐    ┌────────────────────────┐    ┌───────────────────────────────┐
 │ registration_invitations  │───►│ registration_requests  │───►│ fingerprint_enrollment_queue  │
 │ (invite links)            │    │ (forms)                │    │ (waiting line)                │
 └───────────────────────────┘    └───────────┬────────────┘    └───────────────────────────────┘
                                              │ auth_user_id (when the login is made)
                                              ▼
                                         auth.users
```

### 5.2 Priya's rows across every table

```
 registration_invitations   INV7  MEMBER  REDEEMED
            ▲ invitation_id
 registration_requests      REQ7  Priya Shah  priya@mail.com  APPROVED  COMPLETED  auth_user_id=17dc…
            ▲ registration_request_id                                                      │
 fingerprint_enrollment_queue  REQ7  42  ENROLLED  ──deleted when linked──                 ▼
                                                                                       auth.users 17dc…
 profiles                   17dc…  Priya Shah  +9198…  ◄───────────────────────────────────┘
 user_roles                 17dc…  MEMBER  ACTIVE
 member_device_mappings     door-1  "42"  17dc…  active
 subscriptions              17dc…  Monthly  2026-11-29 → 2026-12-28  ACTIVE
 payments                   17dc…  1500  UPI  SUCCESS
 attendance_events          door-1  "42"  17dc…  ENTRY  PROCESSED   18:00
 attendance_events          door-1  "42"  17dc…  EXIT   PROCESSED   19:10
 attendance_sessions        17dc…  in 18:00  out 19:10  COMPLETED
```

### 5.3 What one tap touches, in order

```
 tap "42" at 18:00
     │
     ├─ 1 ─► devices                  door known? secret right? door on?
     ├─ 2 ─► (clock check)            time within 5 min ahead / 7 days back?
     ├─ 3 ─► attendance_sessions      sign out members inside more than 12 h
     ├─ 4 ─► attendance_events        this exact tap already here? (duplicate)
     ├─ 5 ─► member_device_mappings   42 = who?                       ──► Priya
     ├─ 6 ─► user_roles               member or trainer badge active?
     ├─ 7 ─► attendance_events        write the tap as RECEIVED
     ├─ 8 ─► attendance_events        accepted tap by her within 10 s?
     ├─ 9 ─► device_settings          expiry switch? one-visit switch?
     ├─10 ─► subscriptions            plan covers today? (only if expiry switch on, only for IN)
     ├─11 ─► attendance_sessions      open a visit (IN) or close it (OUT)
     ├─12 ─► attendance_events        mark PROCESSED or REJECTED + reason
     ├─13 ─► occupancy_state          +1 or -1 (members only)
     ├─14 ─► occupancy_history        update this hour (if capacity set)
     ├─15 ─► devices                  last seen = now, tap counter
     └─16 ─► device_member_snapshot   work out changes / removed for the reply
```

---

## 6. Life stages (state diagrams)

### 6.1 Invite link

```
            form sent
  ACTIVE ─────────────► REDEEMED      used; cannot be used again
    │
    │ staff cancel
    ▼
  REVOKED                              dead

  Past expires_at: the table still says ACTIVE, but the form refuses it.
```

### 6.2 Sign-up form

```
  PENDING_REVIEW ──Approve──► APPROVED ──(joins the waiting line, section 7)
        │
        └──Reject (reason required)──► REJECTED

  Login making (provisioning_status), on door ACK or Retry account:
  NOT_STARTED ──► IN_PROGRESS ──┬──► COMPLETED   login made; key board row written
                                └──► FAILED      Retry account (or new invite if email_in_use)
```

### 6.3 Waiting line

```
   Approve / staff add
  ────────────► QUEUED ──"who is next?"──► CLAIMED ──"finger saved"──► ENROLLED ──link made──► (row deleted)
                  ▲                          │  │                        │
                  │  10 min passed, and ─────┘  │                        │ no link (email_in_use,
                  │  any door asks "next?"      │                        │ account_failed, …)
                  │                             │                        ▼
                  └── "cancel" (back of line, ──┘                   stuck: taps refused;
                       keeps the number)                            door list still shows "a"

  any of QUEUED / CLAIMED / ENROLLED ──staff cancel──► CANCELLED
```

### 6.4 A visit

```
  tap IN ──► ACTIVE ──tap OUT──────────────────────► COMPLETED
               │
               ├──12 h, no tap out (members only)──► MANUALLY_CLOSED  out time = in + 12 h
               └──staff close──────────────────────► MANUALLY_CLOSED  manually_closed_by = staff
```

### 6.5 A tap

```
  first checks fail ──► not written at all (error reply)
  first checks pass ──► RECEIVED ──all checks pass──► PROCESSED
                            └──any check fails──────► REJECTED + reason
```

### 6.6 A plan

```
  PENDING_PAYMENT ──paid──► SCHEDULED ──start date──► ACTIVE ──end date──► EXPIRED
                                                       │   ▲
                                                 freeze│   │resume / freeze ends
                                                       ▼   │
                                                     FROZEN
  any stage ──staff cancel──► CANCELLED
```

### 6.7 A door

```
  ACTIVE ◄──owner on── INACTIVE
    │ ──owner off────►
    └──owner revoke──► REVOKED     permanent; cannot be switched on; register a new door
  Only the owner can switch or revoke a door.
```

### 6.8 The status letter on the door's list

Worked out by the server, **in this order**. The first "yes" wins.

```
 1  has an ACTIVE trainer badge? ──────────────────────────────────────yes──► "a"
 2  had a trainer badge, and has no member badge at all? ──────────────yes──► "e"
 3  no ACTIVE member badge, OR archived? ──────────────────────────────yes──► "b"
 4  a plan ACTIVE or SCHEDULED that covers today? ─────────────────────yes──► "a"
 5  any plan FROZEN? ──────────────────────────────────────────────────yes──► "f"
 6  never had a plan (other than cancelled ones)? ─────────────────────yes──► "a"
 7  otherwise ────────────────────────────────────────────────────────────────► "e"

 Also: someone stuck at ENROLLED (finger saved, not linked) is listed as "a".
```

| Letter | Meaning |
|---|---|
| `a` | Active member, new member with no plan yet, active trainer, or stuck at ENROLLED |
| `b` | Blocked: no active member badge, or archived |
| `f` | Frozen plan |
| `e` | Expired plan, or trainer removed by the owner |

### 6.9 The door gate check is a separate check

The letter (6.8) is only for the door's screen. When a tap arrives, the server decides with its own checks (section 14). They do **not** always agree:

| Person | Letter on the door | Tap result (expiry switch ON) | Tap result (switch OFF) |
|---|---|---|---|
| Active plan | `a` | accepted | accepted |
| New member, no plan yet | `a` | **refused `membership_expired`** | accepted |
| Frozen plan | `f` | refused `membership_frozen` | accepted |
| Expired plan | `e` | refused `membership_expired` | accepted |
| Member badge suspended | `b` | refused `not_an_active_member_or_trainer` | same |
| Archived, badge still active | `b` | **accepted** | **accepted** |
| Stuck at ENROLLED | `a` | refused `unknown_member_identifier` | same |
| Active trainer | `a` | accepted (no plan check) | accepted |

The bold rows are mismatches (see section 20).

---

## 7. How fingerprint numbers are given out

Numbers are **0 to 999**, shared by **all doors**.

### 7.1 When a number is given

```
 staff press Approve on a form
     │
     ▼
 skip the line completely if any of these:
   • this form is already in the line
   • an old-style reservation for this link is already enrolled or linked
   • the form's login already has an active number
     │ otherwise
     ▼
 old-style reserved number for this link still free? ──yes──► use it
     │ no
     ▼
 lowest free number ──found──► use it
     │ none free
     ▼
 recycle a number (7.3) ──found──► use it, unlink the old owner
     │ none
     ▼
 join the line WITHOUT a number (one is tried again at "who is next?")
```

Staff can also **add an existing member** to the line (Fingerprints screen):
- the person must have an active member or trainer badge;
- they must not already be in the line;
- they get their lowest existing number (1 to 999) not already in the line, else a number at "who is next?".

### 7.2 What "free" means

A number is free if it is **none** of these:
- active on the key board (any door);
- in the line as `QUEUED`, `CLAIMED` or `ENROLLED`;
- an old-style reservation still `RESERVED` or `ENROLLED`.

### 7.3 Recycling (all numbers used)

The server takes the number of a member who **all** of these apply to:
- not an active trainer;
- has had at least one plan that was not cancelled;
- has no plan that is `ACTIVE`, `FROZEN`, `SCHEDULED` or `PENDING_PAYMENT`, and none ending today or later;
- is not inside the gym now;
- whose number is not waiting in the line.

Among those, it picks the one whose last plan **ended longest ago** (ties: last visit longest ago, then lowest number). That person's key board row is switched off. Their number shows up in `removed` for the doors. The diary (`audit_logs`) records it.

If nobody fits: no number (`409 no_free_id` at "who is next?").

**Important for the door:** the reply to "who is next?" says `recycled: true` **only** if the recycling happened at that moment. If it happened earlier, at Approve, the reply says `false`. So the door must **always delete whatever is at that number before saving the new finger.**

---

## 8. The door's 6 messages

Every message carries two headers: `x-device-id` (for example `door-1`) and `x-device-secret`.

```
 DOOR                                                              SERVER
  │ ① GET  /hardware-members              "send me everyone"          │  start-up, then regularly
  │ ─────────────────────────────────────────────────────────────────►│
  │ ② GET  /hardware-enrollment           "who is next?"              │  staff press REGISTER
  │ ─────────────────────────────────────────────────────────────────►│
  │ ③ POST /hardware-enrollment  {"user_id":42}       "finger saved"  │  finger stored
  │ ─────────────────────────────────────────────────────────────────►│
  │ ④ POST /hardware-enrollment  {"user_id":42,"action":"cancel"}     │  finger failed
  │ ─────────────────────────────────────────────────────────────────►│
  │ ⑤ POST /hardware-attendance-events  {"user_id":"42","date","time"}│  someone tapped
  │ ─────────────────────────────────────────────────────────────────►│
  │ ⑥ POST /hardware-device-heartbeat     "I am on"                   │  every 5 minutes
  │ ─────────────────────────────────────────────────────────────────►│
```

`hardware/README.md` says ① every hour. (The comment at the top of `hardware-members/index.ts` says every 10 minutes and describes old reply fields; it is out of date. The reply really sent is in section 10.)

**Every successful (200) reply to all 6 messages also carries 3 extra fields.** The door must apply them every time:

| Field | Example | What the door does |
|---|---|---|
| `multi` | `1` | 1 = more than one visit a day allowed, 0 = one visit a day |
| `changes` | `[{"id":42,"name":"Priya Shah","status":"a"}]` | Add or update these people |
| `removed` | `[19]` | Delete these numbers from the sensor and its list |

How `changes` and `removed` work:

```
 server keeps a "last told" list for each door (device_member_snapshot)

 call arrives ──► build today's list ──► compare with "last told"
                                          │
                                          ├── new or different name/letter ──► changes
                                          ├── in "last told" but not today ──► removed
                                          ▼
                                 save today's list as the new "last told"
```

So each change is sent **once**. If a reply is lost, that change is lost until the next full download ①, which sends the full list.

---

## 9. Replies every message can get

```
 message arrives
      │
      ├── wrong method (GET vs POST)? ─────────────────────► 405 method_not_allowed
      ├── x-device-id or x-device-secret missing? ─────────► 401 unauthorized
      ├── (taps only: size and body checks, section 14.1)
      ├── door unknown, or wrong secret? ──────────────────► 401 unauthorized
      ├── door INACTIVE or REVOKED? ───────────────────────► 403 device_inactive
      ├── server broke? ───────────────────────────────────► 500 server_error
      └── OK ──► message-specific work
```

| Code | `error` | Real-life meaning | Door should |
|---|---|---|---|
| 401 | `unauthorized` | "I don't recognise you" | Check id and secret. Do not keep retrying. |
| 403 | `device_inactive` | "The owner switched you off" | Show "Door off, see desk" |
| 405 | `method_not_allowed` | "Wrong kind of message" | Fix the code |
| 500 | `server_error` | "Server trouble" | Retry later. Keep taps and resend. |
| no reply | | Wi-Fi or internet down | Same as 500 |

These messages update the door's **last seen** time (`devices.last_heartbeat_at`): ① list, ② who is next, ③ finger saved (normal path), ⑤ tap, ⑥ heartbeat. ④ cancel does not.

---

## 10. Message 1: download the list

`GET /hardware-members`

**What the server does:**
1. Common checks (section 9).
2. Everyone on this door stuck at `ENROLLED`: **tries the link again** (works if their login now exists and is active).
3. Builds the list:
   - every active key board row for this door, numbers 0 to 999 (if a number has several rows, the newest wins);
   - name = profile name, or `Member` if empty, cut to 24 letters;
   - plus everyone still `ENROLLED` on this door, as `a`.
4. Works out `changes` and `removed` (section 8).
5. Marks the door as seen.

**Reply 200:**

```json
{
  "ok": true,
  "generated_at": "2026-11-29T12:35:10Z",
  "multi": 1,
  "count": 2,
  "members": [
    { "id": 27, "name": "Mukesh",     "status": "a", "in": false, "tlli": "2026-11-28 18:02:11" },
    { "id": 42, "name": "Priya Shah", "status": "a", "in": true,  "tlli": "2026-11-29 18:00:05" }
  ],
  "changes": [],
  "removed": [19]
}
```

| Field | Meaning |
|---|---|
| `id` | Number |
| `name` | Up to 24 letters. Never phone or email. |
| `status` | `a` / `b` / `f` / `e` (section 6.8) |
| `in` | true = inside now |
| `tlli` | Last time in, India time, or `null` |

**All outcomes:**

| Outcome | Door should |
|---|---|
| 200 | Replace its list with `members`. Delete only numbers in `removed`. |
| A number missing from `members` | **Do not delete it.** Only `removed` deletes. |
| 401 / 403 / 405 / 500 / no reply | **Keep the old list. Delete nothing.** |

---

## 11. Message 2: "who is next?"

`GET /hardware-enrollment`. Staff pressed REGISTER.

```
 1 common checks; mark door as seen
 2 anyone CLAIMED more than 10 minutes ago (any door) ──► back to QUEUED
 3 does THIS door already hold someone (CLAIMED)? ──yes──► send that same person again
       │ no
       ▼
 4 anyone QUEUED? ──no──► reply id: null
       │ yes: the one waiting longest
       ▼
 5 they have a number? ──no──► lowest free ──none──► recycle (7.3) ──none──► 409 no_free_id
       │ yes                        │                     │
       ▼                            ▼                     ▼ recycled: true
 6 mark CLAIMED by this door, start 10-minute hold
 7 reply: number, name (24 letters), how many still QUEUED
```

**All outcomes:**

| Reply | Example | Meaning | Door should |
|---|---|---|---|
| 200, person | `{"ok":true,"id":42,"name":"Priya Shah","waiting":2,"recycled":false,"next_id":42,"multi":1,"changes":[],"removed":[]}` | Enrol Priya at 42. 2 more waiting. | **Delete whatever is at 42**, then save the finger at 42 |
| 200, same person again | same | Asked again while holding her | Same |
| 200, `recycled: true` | `{"id":7,"recycled":true,…}` | 7 was just taken from a long-expired member | Delete the old finger at 7 (always do this anyway) |
| 200, nobody | `{"ok":true,"id":null,"name":null,"waiting":0,"recycled":false,"next_id":null,…}` | Nobody waiting | Show "Nobody waiting" |
| 409 | `{"ok":false,"error":"no_free_id"}` | All numbers used, nobody can be freed | "No free numbers, tell the owner" |
| 401 / 403 / 405 / 500 | section 9 | | |

`next_id` always equals `id` (for older door code).

---

## 12. Message 3: "finger saved" (ACK)

`POST /hardware-enrollment` with `{"user_id": 42}` (`fingerprint_id` also accepted).

**Version 5, live since 2026-11-29.**

### 12.1 The path

```
 1 common checks
 2 body readable JSON? ──no──► 400 invalid_json
 3 user_id a whole number 0 or more? ("042" = 42) ──no──► 400 invalid_fields ["user_id"]
 4 action present but not "cancel"? ──yes──► 400 invalid_fields ["action"]
       ▼
 5 is 42 CLAIMED or ENROLLED by THIS door in the line?
   │
   ├── YES (normal path)
   │     5.1 mark ENROLLED
   │     5.2 try the link: needs a login that is ready and an active member/trainer badge
   │           linked ──────────────────────────────────────────────► 200 LINKED
   │           not linked, and it came from a form ──► step 6
   │           not linked, no form (staff-added) ───────────────────► 200 ENROLLED, reason: null
   │
   └── NO
         5.3 42 already on THIS door's key board? ──yes─────────────► 200 LINKED   (nothing to do)
         5.4 old-style reservation for 42? ──none──────────────────► 404 not_reserved
               on another door ──────────────────────────────────────► 409 enrolled_on_other_device
               otherwise: mark it enrolled, try the link ────────────► 200 ENROLLED or LINKED (reason: null)

 6 make the login (12.2)
       failed ─────────────────────────────────────────────────────► 200 ENROLLED, reason: <why>
       done ──► 7 read the key board back
                    row found ─────────────────────────────────────► 200 LINKED
                    no row ────────────────────────────────────────► 200 ENROLLED, reason: not_linked
```

### 12.2 Making the login

```
 6.1 form APPROVED and has an email? ──no──────────────────────► reason: not_ready
 6.2 form already COMPLETED? ──yes──► go to step 7
 6.3 mark IN_PROGRESS
 6.4 a login with this email already exists?
        │ yes: is it already on ANOTHER form?
        │        yes ──► mark FAILED ─────────────────────────► reason: email_in_use
        │        no  ──► use that login (same person)
        │ no: make a new login
 6.5 write the login on the form  ──► birthday and phone copied to the profile
 6.6 give the Member or Trainer badge (if missing)
 6.7 password email: OFF (sent only if the secret SEND_PASSWORD_EMAIL=true)
 6.8 mark COMPLETED ──► database writes the key board row, deletes the line row
 any step breaks ──► mark FAILED ─────────────────────────────► reason: account_failed
```

### 12.3 All outcomes

| Reply | `reason` | Real-life meaning | Taps work? | Door should | Staff should |
|---|---|---|---|---|---|
| 200 `LINKED`, `linked: true` | `null` | Key on the board | **yes** | Save as `a`, "Welcome" | Nothing |
| 200 `ENROLLED`, `linked: false` | `email_in_use` | That email's login is on someone else's form | no | "Not linked, see desk" | New invite; person uses **their own** email |
| 200 `ENROLLED` | `account_failed` | Making the login broke | no | "Not linked, see desk" | **Retry account** on Registrations |
| 200 `ENROLLED` | `not_linked` | Login made, but no key board row | no | "Not linked, see desk" | Link by hand; report it |
| 200 `ENROLLED` | `not_ready` | Form not approved, or no email | no | "Not linked, see desk" | Check the form; new invite with an email |
| 200 `ENROLLED` | `null` | Staff-added person whose badge is not active, or old-style reservation not linkable yet | no | "Not linked, see desk" | Check the badge |
| 404 | (`error`) `not_reserved` | 42 is not held by this door for anyone | no | Press REGISTER again | |
| 409 | (`error`) `enrolled_on_other_device` | Old-style reservation enrolled on another door | no | Stop | Check which door |
| 400 | `invalid_json` / `invalid_fields` | Bad message | no | Fix the code | |
| 401 / 403 / 405 / 500 | section 9 | | no | Retry later (500) | |

When does `not_reserved` happen? Only when 42 is not held by this door. Note: the 10-minute hold is only released when some door asks "who is next?". So a late "finger saved" still works if no door asked in between.

**Sending "finger saved" twice is safe.** If the first worked, the second gives `LINKED` (step 5.3). If not, it tries again and gives the same reason.

**Before version 5**, the `email_in_use` case wrongly replied `LINKED`. That caused the refused taps for numbers 26, 40 and 41.

---

## 13. Message 4: "cancel"

`POST /hardware-enrollment` with `{"user_id": 42, "action": "cancel"}`

| Reply | Meaning | Door should |
|---|---|---|
| 200 `{"ok":true,"status":"QUEUED","multi":…,"changes":…,"removed":…}` | Priya goes to the **back of the line** and **keeps 42** | Delete any half-saved finger at 42 |
| 404 `not_claimed` | This door was not holding 42 (or the number is over 999) | Nothing to cancel |
| 400 `invalid_fields` ["action"] / ["user_id"], `invalid_json` | Bad message | Fix the code |
| 401 / 403 / 405 / 500 | section 9 | |

---

## 14. Message 5: a tap

`POST /hardware-attendance-events`

### 14.1 What the door sends

```json
{ "user_id": "42", "date": "2026-11-29", "time": "18:00:05" }
```

| Field | Needed? | Notes |
|---|---|---|
| `user_id` | **yes** | Text or whole number. 1 to 100 characters. `"042"` = `42`. Also accepted as `device_member_identifier`. |
| `date` + `time` | recommended | Door's clock, **India time**. Time `HH:MM:SS` or `HH:MM`. |
| `timestamp` | instead of date + time | Unix seconds or milliseconds (a number), or text with a zone, like `"2026-11-29T18:00:05+05:30"`. Also `device_timestamp`. If both are sent, `timestamp` wins. |
| `event_type` | no | `"ENTRY"` or `"EXIT"`, to force the direction (separate in and out doors only) |
| `event_id` | no | Your own code (UUID) for the tap |
| `sequence_number` | no | Your own counter, 1 or more. **Better not to send.** |

No time at all = server time.

### 14.2 What counts as "the same tap"

```
 door sent event_id?  ──yes──► that code is the tap's identity
        │ no
        ▼
 identity = door + number + time
```

- A door that resends a stored tap **with its original time** is safe: counted once (`duplicate: true`).
- A door that sends **no time** gets the server's time. A resend arrives at a new time, so it is a **new** tap. Always send the time.

### 14.3 Checks before the tap is written

These replies mean the tap was **not** saved.

```
 1  method not POST ────────────────────────────────────────► 405 method_not_allowed
 2  headers missing ────────────────────────────────────────► 401 unauthorized
 3  message over 4 KB ──────────────────────────────────────► 413 payload_too_large
 4  not JSON, or not an object ─────────────────────────────► 400 invalid_json
 5  bad fields (list below) ────────────────────────────────► 400 invalid_fields + fields
 6  door unknown or wrong secret ───────────────────────────► 401 unauthorized
 7  door INACTIVE or REVOKED ───────────────────────────────► 403 device_inactive
 8  time over 5 min ahead, or over 7 days old ──────────────► 422 bad_timestamp
 9  (sign out members inside over 12 h)
10  same tap already saved (14.2) ──────────────────────────► 200 duplicate: true, with the earlier answer
11  sequence_number already used by another tap ────────────► 409 sequence_conflict
12  OK ──► write the tap as RECEIVED ──► 14.4
```

| In `fields` | Cause |
|---|---|
| `user_id` | Missing, empty, not text/number, or over 100 characters |
| `timestamp` | Not a number, and not text with a time zone |
| `date_time` | `date` or `time` sent in the wrong shape (and no `timestamp`) |
| `event_id` | Not a proper UUID |
| `event_type` | Not `ENTRY` or `EXIT` |
| `sequence_number` | Not a whole number 1 or more |

### 14.4 Checks after the tap is written

The tap is in the notebook. The first check that fails decides. **All these replies are code 200. Do not resend them.**

```
 who is 42 on THIS door's key board?
   │ nobody ───────────────────────────────────────────────────► REJECTED unknown_member_identifier
   ▼
 active MEMBER or TRAINER badge?
   │ no ───────────────────────────────────────────────────────► REJECTED not_an_active_member_or_trainer
   ▼
 any accepted tap by this person within 10 s before or after (any door)?
   │ yes ──────────────────────────────────────────────────────► REJECTED too_soon
   ▼
 IN or OUT?   forced by event_type; else: inside now ► OUT, not inside ► IN
   │
   ├── IN
   │    expiry switch ON? then check plan for the tap's date:
   │       active trainer ─────────────────────────────────────► (no plan check)
   │       plan ACTIVE/SCHEDULED covering the date ────────────► (ok)
   │       else any FROZEN plan ───────────────────────────────► REJECTED membership_frozen
   │       else ───────────────────────────────────────────────► REJECTED membership_expired
   │    already inside? (only with forced ENTRY) ──────────────► REJECTED already_inside
   │    one-visit switch ON and already came in that day? ─────► REJECTED already_visited_today
   │    otherwise ─────────────────────────────────────────────► PROCESSED ENTRY   visit opened, count +1
   │
   └── OUT
        no open visit? (only with forced EXIT) ────────────────► REJECTED no_active_session
        out time earlier than in time? ────────────────────────► REJECTED exit_before_entry
        otherwise ─────────────────────────────────────────────► PROCESSED EXIT    visit closed, count -1
```

**OUT is never blocked by an expired plan or the one-visit rule.** Nobody is locked inside.

The count changes only for people whose **main badge is MEMBER**. Someone with both member and trainer badges counts as a member.

### 14.5 All tap outcomes

| Reply | Real-life example | Door screen | Resend? |
|---|---|---|---|
| `PROCESSED` `ENTRY` | Priya arrives at 18:00 | "Welcome Priya" | no |
| `PROCESSED` `EXIT` | Priya leaves at 19:10 | "Bye Priya" | no |
| `duplicate: true` | Door resent the 18:00 tap after Wi-Fi came back | treat as the earlier answer | no |
| `REJECTED` `unknown_member_identifier` | Number 41 has no key board row | "Not registered, see desk" | no |
| `REJECTED` `not_an_active_member_or_trainer` | Badge suspended; or only an owner/desk badge | "Blocked, see desk" | no |
| `REJECTED` `too_soon` | Pressed twice in 3 seconds | nothing | no |
| `REJECTED` `membership_expired` | Plan ended, or no plan yet, switch ON | "Membership expired" | no |
| `REJECTED` `membership_frozen` | Plan paused, switch ON | "Membership frozen" | no |
| `REJECTED` `already_inside` | Forced ENTRY while inside | (separate doors only) | no |
| `REJECTED` `already_visited_today` | Came at 07:00, back at 19:00, one-visit ON | "Already visited today" | no |
| `REJECTED` `no_active_session` | Forced EXIT while not inside | (separate doors only) | no |
| `REJECTED` `exit_before_entry` | OUT time earlier than IN time (clock problem) | "See desk" | no |
| 400 `invalid_json` / `invalid_fields` | Door code bug | | no: fix code |
| 401 `unauthorized` | Wrong secret | | no: fix settings |
| 403 `device_inactive` | Door switched off | "Door off" | no |
| 405 `method_not_allowed` | GET instead of POST | | no: fix code |
| 409 `sequence_conflict` | Reused `sequence_number` | | no: stop sending it |
| 413 `payload_too_large` | Over 4 KB | | no: fix code |
| 422 `bad_timestamp` | Clock wrong or tap over 7 days old | | no: fix clock |
| 500 / no reply | Server or internet trouble | | **yes: keep it, resend with the same time** |

Every 200 reply also has `person`: `MEMBER`, `TRAINER`, or `null` (nobody matched, or no active badge). A `duplicate` reply has no `person`.

### 14.6 Members vs trainers

| | Member | Trainer only |
|---|---|---|
| Tap recorded | yes | yes |
| Counted in "people inside" | **yes** | **no** |
| Signed out after 12 h | **yes** | **no** |
| Plan check (switch ON) | yes | no |
| Who sees them inside | staff only | staff only; members see only "2 trainers here" |

---

## 15. Message 6: heartbeat

`POST /hardware-device-heartbeat`, every 5 minutes. Body can be empty.

**Server does:** common checks, mark door as seen, **sign out members inside over 12 hours**, then `changes` and `removed`.

| Reply | Door should |
|---|---|
| 200 `{"ok":true,"multi":1,"changes":[…],"removed":[…]}` | Apply all three |
| 401 / 403 / 405 / 500 / no reply | Section 9 |

---

## 16. Things that go wrong at the door itself

No server reply involved.

| Situation | What happens | What to do |
|---|---|---|
| Sensor finds no match | **Nothing is sent** to the server | "Try again". Not registered? See desk. |
| Wet, dirty or cut finger | Same | Wipe, retry; enrol a second finger |
| Wi-Fi down | Taps cannot be sent | Keep taps **with their real time**; send later (accepted up to 7 days old). Use the local list for names. |
| Power cut | Door restarts | Download the list again (①) |
| Clock wrong | `422 bad_timestamp`, or wrong times | Set the clock from the internet (NTP) at start-up |
| Sensor full | Cannot save more | Many hold only 162, 200 or 300. The server gives out up to 1000. Tell the owner. |
| Sensor cannot use slot 0 | Some start at 1 | Tell the owner (the server may hand out 0) |
| Secret leaked | Anyone could pretend to be the door | Owner revokes it, registers a new door, new secret |
| Second door added | Fingers are only on the first sensor | Everyone enrols again on the second door |
| Lock stuck | "Welcome" but door closed | Hardware fix; taps still recorded |

---

## 17. Outcomes on the staff side (app)

### 17.1 Invite link

| Action | Result |
|---|---|
| Owner or desk makes a **member** link | Link + QR shown **once** |
| Desk tries to make a **trainer** link | Refused: "Only the owner can invite a trainer" |
| Link length under 15 minutes or over 7 days | Refused: "The link must last between 15 minutes and 7 days" |

### 17.2 The person fills the form

| What happens | Result |
|---|---|
| Link valid, form OK | Form `PENDING_REVIEW`, link `REDEEMED` |
| Link expired, used, cancelled or wrong | "Invitation is invalid, expired or already used" |
| Name empty | "Full name is required" |
| Phone missing or not a 10-digit Indian mobile | "A 10-digit mobile number is required" |
| Trainer link, trainer details missing | "Trainer application details are required" |
| Email empty | **Allowed**, but the door ACK later says `not_ready` (no login without email) |
| Email already used by someone | **Allowed** today (no check). Door ACK says `email_in_use`. |

### 17.3 Review (Registrations screen)

| Action | Result |
|---|---|
| Approve | Form `APPROVED`. Person joins the waiting line with a number (section 7). |
| Reject without a reason | Refused: "A rejection reason is required" |
| Reject with a reason | Form `REJECTED` |
| Desk reviews a **trainer** form | Refused: "Only an owner can review trainer applications" |
| Form already reviewed | Refused: "Application not found or already reviewed" (or "already reviewed") |
| Not owner or desk | Refused: "Insufficient permissions" |

### 17.4 Retry account (Registrations screen)

| Case | Result |
|---|---|
| Login made, badge given | "Account created (password emails are turned off)". (With emails on: "Account created and password setup email sent".) Key board row written if the finger is saved. |
| Already done | "Account has already been provisioned" |
| Email already has a login | **Fails**: "Account provisioning failed. An authorized staff member can retry." Retrying will not help: use a new invite. |
| Password email fails | **Fails** the same way (here, unlike the door ACK, a failed email fails it) |
| Desk on a trainer form | "Only an owner can provision trainer accounts" |
| No email | "An email address is required for login and password setup" |
| Already running | "Provisioning is already in progress or cannot be retried" |

### 17.5 Fingerprints screen

| Action | Who | Result / refusal |
|---|---|---|
| Cancel someone in line | owner, desk | Marked `CANCELLED`. Refused if already gone: "Not in the queue any more" |
| Add an existing member to the line | owner, desk | Refused if badge not active: "That person is not an active member or trainer"; if already waiting: "Already in the queue" |
| Link a number by hand | owner, desk | Refused: number not 0 to 999; "Device not found"; person not active; "That fingerprint ID is waiting for a new registration"; "That fingerprint ID is linked to someone else. Remove that link first" |
| Unlink a number | owner, desk | Row switched off. Doors get it in `removed`. |
| Switch a door off / on | owner only | Door gets `403` while off |
| Revoke a door | owner only | Permanent: "A revoked device cannot be turned back on. Register a new one" |
| Door switches (expiry, one visit a day) | owner | Section 4.11 |

---

## 18. Things that run by themselves

| Job | When (India time) | What it does |
|---|---|---|
| `close-stale-sessions` | every 5 minutes | Signs out members inside over 12 h (out time = in + 12 h), fixes the count. Also runs on every tap and heartbeat. Trainers never. |
| `membership-daily` | 00:05 every night | Ends finished plans, starts scheduled ones, ends scheduled freezes, renewal reminders |
| `billing-daily` | 00:15 every night | Billing jobs (renewal bills, dues) |
| `archive-expired-posts` | every hour | Hides community posts past their end date |
| `chat-weekly-purge` | Monday 03:00 | Cleans up old chats |

Database triggers (run on a change, not on a clock):

| When | What happens |
|---|---|
| A form becomes `APPROVED` | Person joins the waiting line (section 7) |
| A login is written on a form | Birthday and phone copied to the profile |
| A form becomes `COMPLETED` | Key board row written; waiting-line row deleted |

---

## 19. Real-life scenarios

### 19.1 Priya joins and visits (everything works)

```
 Mon 10:00  Desk makes link (1 day) ──────────────► invitations: ACTIVE
 Mon 10:05  Priya fills form ─────────────────────► requests: PENDING_REVIEW · invitations: REDEEMED
 Mon 10:10  Desk approves ────────────────────────► requests: APPROVED · line: "Priya, 42, QUEUED"
 Mon 10:12  REGISTER ► "42, Priya Shah" ──────────► line: CLAIMED (door-1)
 Mon 10:13  Finger saved ► door says so ──────────► line: ENROLLED
                                                     login made · MEMBER badge (no email: emails off)
                                                     key board "42 = Priya" · line row deleted
            Door gets LINKED ──────────────────────► door list: 42, Priya Shah, a
 Mon 10:15  Pays ₹1,500 UPI ───────────────────────► subscriptions: Monthly ACTIVE · payments: SUCCESS
 Mon 18:00  Tap ► PROCESSED ENTRY ─────────────────► visit ACTIVE · count 13 ► 14 · app: "You're in"
 Mon 19:10  Tap ► PROCESSED EXIT ──────────────────► visit COMPLETED (1 h 10 m) · count 14 ► 13
```

### 19.2 Two people share an email (the bug)

Rohan has an account with `rohan@mail.com`. His brother Arjun fills a form with the same email.

| | Before the fix (v4) | Now (v5) |
|---|---|---|
| Arjun's "finger saved" | `LINKED` (wrong) | `ENROLLED`, `reason: email_in_use` |
| Arjun's form | stuck `IN_PROGRESS` | `FAILED` |
| Key board | no row | no row |
| Door list | Arjun shown as `a` | Arjun shown as `a` (gap, section 20) |
| Arjun's tap | `unknown_member_identifier` | same, but everyone was told at enrolment |
| Fix | | New invite; Arjun uses **his own** email |

### 19.3 New member with no plan yet

Priya is linked at 10:13 but has not paid. Her letter is `a`.
- Expiry switch **OFF**: she gets in.
- Expiry switch **ON**: refused `membership_expired`, even though the door shows `a`.

### 19.4 Double press

18:00:05 and 18:00:08: first `PROCESSED ENTRY`, second `REJECTED too_soon`.

### 19.5 Forgot to tap out

In at 18:00, walks out without tapping. By 06:05 next day the 5-minute job closes the visit: `MANUALLY_CLOSED`, out time 06:00, count −1. Her next tap is a fresh IN.

### 19.6 Plan expired

Switch ON: IN refused `membership_expired`. Switch OFF: she gets in. If she is inside already, OUT always works.

### 19.7 Frozen plan

Switch ON: `REJECTED membership_frozen`. Switch OFF: gets in.

### 19.8 One visit a day

Owner turns off "More than one visit a day". In 07:00, out 08:00, back 19:00: `REJECTED already_visited_today`.

### 19.9 Wi-Fi drops

Down 17:50 to 18:30. Tap at 18:00 stored with time 18:00:05. Sent at 18:30: `PROCESSED ENTRY`, in-time 18:00:05. Sent twice: second is `duplicate: true`.

### 19.10 Door clock wrong

Door says 18:20, real time 18:00: `422 bad_timestamp`. Fix the clock.

### 19.11 Suspended badge

Owner suspends Priya. Letter `b`. Tap `REJECTED not_an_active_member_or_trainer`.

### 19.12 Finger fails during REGISTER

Door sends "cancel" for 42: `QUEUED`. Back of the line, keeps 42.

### 19.13 Staff walk away mid-REGISTER

Door holds Priya at 42. Nothing for 15 minutes. Then:
- If no door asked "who is next?" in between: "finger saved" for 42 **still works**.
- If a door asked: Priya went back to `QUEUED`; "finger saved" for 42 gets `404 not_reserved`. Press REGISTER again.

### 19.14 All numbers used

Approve gives Arjun the number of the member whose plan ended longest ago (for example 7). That member is unlinked; doors get 7 in `removed`. If nobody can be freed, Arjun waits without a number; at REGISTER: `409 no_free_id`.

### 19.15 Trainer Ravi

In at 09:00: `PROCESSED ENTRY`, `person: TRAINER`. Count unchanged. Not signed out by the 12-hour rule.

### 19.16 Owner taps the door

The owner has only an `OWNER` badge and a number on the key board. Tap: `REJECTED not_an_active_member_or_trainer`.

### 19.17 Door switched off

Every message: `403 device_inactive`. The door keeps its list.

---

## 20. Known gaps found while checking

Found on 2026-11-29 while checking this guide against the live system. **None of these are fixed yet.**

| # | Gap | Effect | Where |
|---|---|---|---|
| 1 | People stuck at `ENROLLED` are on the door's list as `a` | Door says "active", server refuses their taps (for example Arjun in 19.2) | `private.device_rows` |
| 2 | New member with no plan: letter `a`, but refused when the expiry switch is ON | Door and server disagree | `private.device_status_letter` vs `private.device_access_status` |
| 3 | Archived member with an active badge: letter `b`, but taps accepted | Door says "blocked", server lets them in | tap check does not look at `member_archive` |
| 4 | No duplicate-email check at the form or at Approve | Problem shows only at the door ACK | `submit_registration`, `registration-decision` |
| 5 | Comment at the top of `hardware-members/index.ts` describes old reply fields (`access`, `remove`, every 10 minutes) | Misleading for developers | `supabase/functions/hardware-members/index.ts` |
| 6 | Retry account fails when the password email fails; the door ACK does not (only matters if emails are switched back on; all emails are off since 2026-11-29) | Different behaviour for the same step | `registration-provision` vs `hardware-enrollment` |

---

## 21. Quick lookup: every code

### 21.1 Error codes (`"ok": false`)

| HTTP | `error` | From | Meaning |
|---|---|---|---|
| 400 | `invalid_json` | ③ ④ ⑤ | Message not readable |
| 400 | `invalid_fields` | ③ ④ ⑤ | Fields wrong; `fields` lists them |
| 401 | `unauthorized` | all | Unknown door, wrong or missing secret |
| 403 | `device_inactive` | all | Door off or revoked |
| 404 | `not_reserved` | ③ | Number not held by this door |
| 404 | `not_claimed` | ④ | This door was not holding that number |
| 405 | `method_not_allowed` | all | Wrong GET / POST |
| 409 | `enrolled_on_other_device` | ③ | Old-style reservation on another door |
| 409 | `no_free_id` | ② | All numbers used |
| 409 | `sequence_conflict` | ⑤ | `sequence_number` reused |
| 413 | `payload_too_large` | ⑤ | Over 4 KB |
| 422 | `bad_timestamp` | ⑤ | Over 5 min ahead or 7 days old |
| 500 | `server_error` | all | Server trouble: retry |

### 21.2 "Finger saved" replies (`"ok": true`)

| status | reason | Taps work? |
|---|---|---|
| `LINKED` | `null` | yes |
| `ENROLLED` | `email_in_use` | no |
| `ENROLLED` | `account_failed` | no |
| `ENROLLED` | `not_linked` | no |
| `ENROLLED` | `not_ready` | no |
| `ENROLLED` | `null` | no |
| `QUEUED` | (cancel reply) | no, back in line |

### 21.3 Tap reasons (`"status": "REJECTED"`)

| reason | Short meaning |
|---|---|
| `unknown_member_identifier` | Number not on this door's key board |
| `not_an_active_member_or_trainer` | No active member or trainer badge |
| `too_soon` | Same person within 10 seconds |
| `membership_expired` | No plan covering the day, switch ON |
| `membership_frozen` | Frozen, switch ON |
| `already_inside` | Forced ENTRY while inside |
| `already_visited_today` | One visit a day, already came |
| `no_active_session` | Forced EXIT while not inside |
| `exit_before_entry` | OUT earlier than IN |

### 21.4 Every status list in the database

| Table . column | Values |
|---|---|
| `user_roles.role` | OWNER, RECEPTIONIST, TRAINER, MEMBER |
| `user_roles.status` | ACTIVE, SUSPENDED |
| `registration_invitations.status` | ACTIVE, REDEEMED, REVOKED |
| `registration_requests.registration_type` | MEMBER, TRAINER |
| `registration_requests.status` | PENDING_REVIEW, APPROVED, REJECTED |
| `registration_requests.provisioning_status` | NOT_STARTED, IN_PROGRESS, COMPLETED, FAILED |
| `fingerprint_enrollment_queue.status` | QUEUED, CLAIMED, ENROLLED, LINKED, CANCELLED |
| `devices.status` | ACTIVE, INACTIVE, REVOKED |
| `attendance_events.event_type` | ENTRY, EXIT |
| `attendance_events.processing_status` | RECEIVED, PROCESSED, REJECTED |
| `attendance_sessions.status` | ACTIVE, COMPLETED, MANUALLY_CLOSED |
| `subscriptions.status` | PENDING_PAYMENT, SCHEDULED, ACTIVE, FROZEN, EXPIRED, CANCELLED |
| `payments.payment_method` | CASH, UPI, CARD, BANK_TRANSFER, ONLINE_GATEWAY, OTHER |
| `payments.status` | PENDING, SUCCESS, FAILED |
| Door status letter | a, b, f, e |
