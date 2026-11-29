# Incident report: fingerprint taps rejected with `unknown_member_identifier`

| | |
|---|---|
| **Status** | Fixed on the server (`hardware-enrollment` v5, deployed 2026-11-29). One open follow-up (section 7). |
| **Reported** | 2026-11-28, by the hardware co-developer, during device and Postman testing |
| **Severity** | High: newly registered members could not enter, while the server told the door they were registered |
| **Component** | Server, Edge Function `hardware-enrollment` (fingerprint ACK step). **Not the device or the firmware.** |
| **Investigated against** | Live project `gym-management-dev`: tables, database functions, deployed Edge Function code |

---

## 1. Summary

When the door confirmed a saved finger (the ACK), the server replied `LINKED` even when it had **not** linked the fingerprint number to anyone. Every later tap with that number was rejected with `unknown_member_identifier`.

It happened only for sign-ups that reused an email that already belonged to another account. All failing test members had been registered with the same email (a shared test email). Mukesh (ID 27) worked because his email was unique.

The server now checks every step and replies `LINKED` only after it has confirmed the link exists. If the email is already taken it replies `ENROLLED` with `reason: "email_in_use"`, so the door and the desk know at once.

---

## 2. What was reported

### 2.1 Steps that should have worked

1. A new member, **TestMember1_ID41**, was created: invite link, form filled, approved from the Receptionist page.
2. Postman, `GET /hardware-enrollment`. The server returned ID **40**, name **TestMember1_ID40**.
3. Postman, `POST /hardware-enrollment`:

```json
{ "user_id": 41 }
```

Server reply:

```json
{
  "ok": true,
  "status": "LINKED",
  "linked": true,
  "multi": 1,
  "changes": [ { "id": 41, "name": "TestMember1_ID41", "status": "a" } ],
  "removed": []
}
```

4. Postman, `POST /hardware-attendance-events`:

```json
{ "user_id": 41, "date": "2026-11-28", "time": "11:20:00" }
```

Server reply:

```json
{
  "ok": true,
  "multi": 1,
  "changes": [],
  "removed": [],
  "duplicate": false,
  "status": "REJECTED",
  "reason": "unknown_member_identifier",
  "event_type": "ENTRY",
  "person": null
}
```

The real device had been failing the same way. It was first assumed to be a device problem.

### 2.2 Other observations in the report

- The member list from the server (`GET /hardware-members`) **showed** the failing members, for example ID 26 "Dhritiman Roy" with status `a`, next to ID 27 "Mukesh". ID 27 could enter; ID 26 could not.
- Only some IDs failed. The first guess was members with the same name.
- `duplicate` was `false` in the tap reply.
- Request: show the fingerprint ID on the Registration and Member pages.

### 2.3 Answers to the questions raised

| Question | Answer |
|---|---|
| Is it because they have the same name? | **No.** The name plays no part. The shared **email** was the cause. |
| `duplicate` is `false`, so is it not a duplicate? | `duplicate` means "this exact tap was already received" (same door, number and time). It says nothing about duplicate people. |
| Why does the member list show ID 26 if the server says unknown? | The list also includes people whose finger is saved but **not yet linked** (waiting-line status `ENROLLED`), shown as `a`. The tap check only looks at linked numbers. This mismatch is still open (section 7). |
| Is the device wrong? | **No.** The device sent correct messages. The server's ACK reply was wrong. |

---

## 3. Impact

- Every member whose sign-up email was already used by another account got a false `LINKED` and could never tap in.
- Neither the door nor the staff were told that anything had failed.
- Affected live test data: **12 registrations** with a shared test email. Only the first one has a working account. The others are stuck, and their numbers are on hold: 26, 32, 33, 35, 36, 37, 38, 39, 40, 41, 42.
- No real members were affected. All affected rows are test data.

---

## 4. Root cause

### 4.1 In one sentence

The ACK step tried to attach the new sign-up to an existing login. The database refused. The code ignored the refusal and reported success.

### 4.2 Step by step (before the fix)

```
 door: POST /hardware-enrollment {"user_id": 41}
   │
   ▼
 1 waiting line: number 41 marked ENROLLED (finger saved). Not linked yet: no login on the form.
   │
   ▼
 2 provision(): make the login for this form
     2a a login with this email already exists (it belongs to the first Dhritiman Roy form) ► reuse it
     2b write that login on this form  ──► DATABASE REFUSES
                                           (each login can be on only one form: UNIQUE auth_user_id)
                                           the code did not check the error, and carried on
     2c mark the form COMPLETED "where auth_user_id = that login" ──► matches 0 rows
                                           0 rows is not an error, so the code saw success
     2d return "success"
   │
   ▼
 3 reply to the door: "LINKED", linked: true      ◄── WRONG. No key board row was ever written.
   │
   ▼
 door: tap 41 ──► server looks up 41 on the key board (member_device_mappings) ──► nothing
              ──► REJECTED unknown_member_identifier
```

### 4.3 Evidence from the live database

Key board (`member_device_mappings`), the table every tap is checked against:

| Number | Row |
|---|---|
| 26 (Dhritiman Roy) | none |
| 27 (Mukesh) | active |
| 40 (TestMember1_ID40) | none |
| 41 (TestMember1_ID41) | none |

Sign-up forms (`registration_requests`) and waiting line:

| Number | Waiting line | Form | Login creation | Login on form | Email |
|---|---|---|---|---|---|
| 26 | ENROLLED | APPROVED | IN_PROGRESS | empty | shared test email |
| 40 | ENROLLED | APPROVED | IN_PROGRESS | empty | shared test email |
| 41 | ENROLLED | APPROVED | IN_PROGRESS | empty | shared test email |
| 27 | left (linked) | APPROVED | COMPLETED | set | unique email |

### 4.4 Why it went unnoticed

- Nothing checks for duplicate emails when the form is sent or when staff approve.
- The ACK reply was built from "did the code throw?" instead of "does the link exist?".
- The member list showed unlinked people as active (`a`), which made it look as if they were registered.

### 4.5 Side note: the ID mismatch in the test

`GET /hardware-enrollment` handed out **40**, but the ACK was sent for **41**. The server accepted 41 because 41 was still held by the same door from an earlier attempt (status `ENROLLED`). This did not cause the bug. **The door should always ACK the number that "who is next?" returned.**

---

## 5. Fix

### 5.1 Server change (deployed)

`supabase/functions/hardware-enrollment/index.ts`, deployed as **version 5** on 2026-11-29. Committed locally as `5eb9f0f`.

1. **Every database step is checked.** Any error stops the step, marks the form `FAILED`, and is reported.
2. **Duplicate email is detected.** If the email's login already belongs to another form, the form is marked `FAILED` and the reply says `email_in_use`. The existing account is not touched: no role is given to it.
3. **The final "completed" step must change exactly that form.** Zero rows changed now counts as a failure.
4. **`LINKED` only after a read-back.** After making the login, the server reads the key board. It replies `LINKED` only if the row is there; otherwise `reason: "not_linked"`.
5. **New `reason` field** in the ACK reply. It is added to the existing fields, so older door code keeps working.

### 5.2 New ACK replies

| Reply | `reason` | Meaning | Door should | Staff should |
|---|---|---|---|---|
| `LINKED`, `linked: true` | `null` | Linked. Taps will work. | Save as active | Nothing |
| `ENROLLED`, `linked: false` | `email_in_use` | The email already belongs to another account | Show "Not linked, see desk" | New invite; the member uses **their own** email |
| `ENROLLED` | `account_failed` | Creating the login failed | Show "Not linked, see desk" | **Retry account** on Registrations |
| `ENROLLED` | `not_linked` | Login made, but the link is missing | Show "Not linked, see desk" | Link the number by hand; report it |
| `ENROLLED` | `not_ready` | Form not approved, or has no email | Show "Not linked, see desk" | Check the form |

`hardware/README.md` (section 6, step 3b) has been updated with these.

### 5.3 Request from the report: show the ID in the app

The **Registrations** and **Members** screens now show the fingerprint ID.

| Screen | What shows |
|---|---|
| Registrations (owner and front desk) | `ID 41` beside each sign-up, plus its state: Waiting at the reader · At the reader now · Finger saved, not linked · Linked |
| Members list (owner) | `ID 27` at the start of each row's detail line |
| Members list (front desk) | Same |
| Member page (owner and front desk) | A **Fingerprint ID** row in the details card (`Not linked` if none). Several numbers show as `21, 25`. |

Why the Registrations screen showed no ID before: it read only the **older** reservation table. Sign-ups made in the current flow get their number in the waiting line at approval, so the screen never found it.

Changes:
- New read-only database function `list_registration_fingerprints()`, available to owner and front desk only (migration `supabase/migrations/20261129100000_registration_fingerprint_ids.sql`, applied).
- `src/features/owner/RegistrationsPage.tsx`, `src/features/owner/api.ts`, `src/features/owner/MembersPage.tsx`, `src/features/reception/ReceptionPages.tsx`, `src/features/staff/members-api.ts`, `src/features/staff/MemberDetailsPanel.tsx`.

---

## 6. Verification

| Check | Result |
|---|---|
| `hardware-enrollment` v5 deployed and starts | Done: answers a wrong secret with `401 unauthorized` |
| ACK for an `email_in_use` member returns `ENROLLED` + `email_in_use` | **Not yet run.** Needs the `door-1` secret. |
| ACK for a member with a fresh email returns `LINKED`, and the tap is accepted | **Not yet run.** |
| `list_registration_fingerprints()` as an owner | Done: returns every sign-up with its number and state (for example 41 = ENROLLED, 27 = LINKED) |
| `list_registration_fingerprints()` without login | Done: refused (`permission denied`) |
| App builds (type check + production build) | Done |
| IDs on screen at 360 px phone width | **Not yet checked** |

### Test to run (hardware co-developer)

1. Re-send the ACK for an affected number:
   `POST /hardware-enrollment` `{"user_id": 41}`
   **Expected:** `"status": "ENROLLED"`, `"linked": false`, `"reason": "email_in_use"`.
2. Make a new invite. Fill the form with an email **never used before**. Approve it.
3. `GET /hardware-enrollment`. Note the `id`.
4. `POST /hardware-enrollment` with **that same id**.
   **Expected:** `"status": "LINKED"`, `"reason": null`.
5. `POST /hardware-attendance-events` with that id and the current date and time.
   **Expected:** `"status": "PROCESSED"`, `"event_type": "ENTRY"`.
6. Check the ID is shown on the Registrations page and on the member's page.

---

## 7. Open follow-ups

| # | Item | Effect | Suggested action |
|---|---|---|---|
| 1 | No duplicate-email check when the form is sent or at Approve | The problem shows only at the door ACK | Block it at the form and at Approve (proposal in `docs/alt.md`) |
| 2 | The member list (`GET /hardware-members`) shows unlinked people (`ENROLLED`) as `a` | The door shows them as active, but their taps are refused | List them as not linked, or leave them out until linked |
| 3 | 11 stuck test sign-ups and their held numbers (26, 32, 33, 35–42) | Numbers stay on hold | Cancel them from Fingerprints → Waiting, or ask for a clean-up script |
| 4 | Retry account cannot fix an `email_in_use` sign-up | Retrying fails again | Make a new invite with a different email |
| 5 | The `door-1` secret was shared in chat | Anyone holding it could pretend to be the door | Revoke it and register a new door before going live |

---

## 8. For the future

- A reply must describe what is true in the database, not whether the code threw an error. The ACK now reads the link back before saying `LINKED`.
- Check every database call's `error`, and treat "0 rows changed" as a failure where a row must change.
- Find duplicate people at the start (form and Approve), not at the door.
