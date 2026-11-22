# Fingerprint door: guide for the device developer

You are building the part that runs on the **ESP32** at the gym door.

**Your job in one sentence:** when the fingerprint reader recognises a finger, send **one web request** to our server saying *"person 7 just tapped"*. That is all. Our server does the rest.

```
Finger → Fingerprint reader → ESP32 → (Wi-Fi) → our server → the gym app
                              you build this
```

You do **not** need to decide IN or OUT, keep counters, make IDs, or store fingerprints. The first tap of a person is their IN, the next tap is their OUT. The server works that out.

---

## 1. What you need from the gym owner

Ask the owner for these three things (they register the device in the app: *More → Attendance and devices → Devices*):

| What | Example | Notes |
|---|---|---|
| **Address** | `https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-attendance-events` | Same for every door |
| **Device ID** | `door-1` | Chosen by the owner |
| **Secret** | a long string of letters and numbers | Like a password for this one door. The app shows it **once**. Keep it out of git and out of screenshots. |

---

## 2. The one request

Send an HTTPS **POST** with two headers and a tiny JSON body.

```
POST https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-attendance-events

Headers:
  x-device-id:      door-1
  x-device-secret:  <the secret>
  content-type:     application/json

Body:
  { "user_id": "7" }
```

`user_id` is **whatever number the fingerprint reader gives you for the finger that matched** (as text or as a number, both work). Numbers run from **1 to 999**. `"007"` and `7` are treated as the same person.

### Try it from a computer first (PowerShell)
```powershell
Invoke-RestMethod -Method Post `
  -Uri "https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-attendance-events" `
  -Headers @{ "x-device-id" = "door-1"; "x-device-secret" = "<secret>" } `
  -ContentType "application/json" `
  -Body '{"user_id":"7"}'
```
A good answer: `ok: True`, `status: PROCESSED`, `event_type: ENTRY`. Run it again after 11 seconds and you get `EXIT`.

### Or use the pretend device
In the project, `scripts/esp32-mock.mjs` behaves like your ESP32. It is a good way to see what the server does before the hardware is ready (see the end of this file).

---

## 3. What the server answers

Always read the **HTTP number** the server sends back.

| You get | Meaning | What your code should do |
|---|---|---|
| **200** with `"status":"PROCESSED"` | Recorded. `event_type` is `ENTRY` (in) or `EXIT` (out). | Done. Maybe flash a green light. |
| **200** with `"duplicate":true` | The server already had this tap. | Done. Treat as success. |
| **200** with `"status":"REJECTED"` and a `reason` | The server saved the tap but could not use it. | **Do not retry.** Show a red light if you like. Reasons below. |
| **400** | Something in your message is wrong. The answer names the field. | Fix the code. Don't retry the same message. |
| **401** | Wrong Device ID or secret. | Check the settings. Don't retry. |
| **403** | The owner switched this device off. | Tell the owner. Don't retry. |
| **409** | `sequence_number` was already used (only if you send it). | Don't send `sequence_number`, or use a new one. |
| **422** | The time you sent is more than 5 minutes in the future, or older than 7 days. | Fix the device's clock. |
| **500**, or **no answer at all** | Server or network trouble. | **Keep the tap and try again later** (see section 5). |

**Reasons you may see inside a 200 "REJECTED":**

| `reason` | Meaning |
|---|---|
| `unknown_member_identifier` | This fingerprint number is not linked to anyone yet. The owner links it in the app. |
| `too_soon` | The same person tapped twice within 10 seconds. The second tap is ignored on purpose. |
| `not_an_active_member_or_trainer` | The person is linked but their account is not active. |
| `membership_expired` | The member has no active plan today. Only happens when the owner turned on *Block expired memberships at the door*. Show "Membership expired". |
| `membership_frozen` | The member's plan is paused (frozen). Same switch as above. |
| `already_inside`, `no_active_session`, `exit_before_entry` | Only appear if you force a direction (not recommended). |

---

## 4. What the gym app does with it (so you know what to expect)

- **First tap** of a person → IN. **Next tap** → OUT. The app shows the times and how long they stayed.
- **Two taps within 10 seconds** by the same person → the second is ignored.
- **Leaving (OUT) is never blocked**, even when the membership has expired.
- **Members** who never tap out are signed out automatically **12 hours** after they came in.
- **Trainers** are tracked too, but never auto-signed-out and not counted in the "people in the gym" number.
- Every tap, including rejected ones, shows in the owner's *Fingerprint log* in the app. That is the first place to look when something seems wrong.

---

## 5. Wi-Fi drops and retries (important)

If the Wi-Fi is down or the server is slow, **keep the tap in memory and send it again later**. But there is one trap:

> If the server received your tap but its answer got lost, and you send it again, the server could think it is a **new** tap and flip IN to OUT.

To make a resend safe, give each tap **something unique that stays the same when you resend it**. Pick one:

1. **Best: send the time of the tap** (works if the ESP32 knows the time from the internet, "NTP"):
   ```json
   { "user_id": "7", "timestamp": 1731575077 }
   ```
   `timestamp` is a **number**: Unix seconds (like `1731575077`) or milliseconds. Or text in ISO form **with a time zone**, like `"2026-11-14T18:30:00+05:30"`. A number written as text (`"1731575077"`) is **not** accepted. Sending the same `user_id` with the same `timestamp` again is recognised as the same tap and does nothing the second time.
2. **If the ESP32 has no clock:** send a random ID of your own for each tap (a UUID) and reuse it when resending:
   ```json
   { "user_id": "7", "event_id": "3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c" }
   ```
3. If you send neither, **do not resend automatically** after a lost answer (you can't tell if it arrived).

Taps saved while offline can be up to **7 days** old and still be accepted. They are processed in the order they arrive.

Other optional fields (usually leave them out): `event_type` (`"ENTRY"` or `"EXIT"` to force a direction), `sequence_number` (your own counter).

---

## 6. Fingerprint numbers and people

- The reader keeps the fingerprints. **Never send or store the fingerprint itself.** You only send the number the reader gives for the matched finger.
- New members get their number from the server when staff press **REGISTER** on the reader (section 8b). You do not choose numbers yourself.
- The owner can also link a number by hand: *More → Attendance and devices → Devices → Link fingerprints* (numbers 1 to 999 only). Until a number is linked, taps show as "Fingerprint not linked to a member".

---

## 7. Security rules

- Always use **HTTPS**. For quick tests you can skip certificate checking (`client.setInsecure()` in the example), but for the real door load the proper root certificate.
- The **secret** goes in a header, never in the web address. Don't print it to logs.
- One secret per door. If a secret leaks, tell the owner so they can register a new device.
- Don't try to talk to the database directly. This one address is the only door in.

---

## 8. Heartbeat (optional)

To tell the owner the device is alive, send a POST with the same two headers (no body needed) every few minutes:

```
POST https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-device-heartbeat
```
Answer `200 {"ok":true}`. The app shows the device's "last seen" time.

---

## 8a. Full member list (download at boot and every 10 minutes)

The reader can keep a copy of who is linked, so it can show a name and "Membership expired" without waiting for the server.

```
GET https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-members
Headers: x-device-id, x-device-secret
Answer:
{ "ok": true, "generated_at": "2026-11-21T10:00:00Z", "enforce_membership_expiry": false, "count": 2,
  "members": [ { "id": 7, "name": "Asha K", "status": "ACTIVE", "access": true },
               { "id": 8, "name": "Ravi S", "status": "EXPIRED", "access": true } ],
  "remove":  [ 12 ] }
```

- `name` is at most 24 characters. No phone numbers or emails are sent.
- `status` is `ACTIVE`, `TRAINER`, `FROZEN`, `EXPIRED` or `BLOCKED`. `access` is what the door should do today. While the owner's switch is off, everyone except `BLOCKED` has `access: true`.
- `remove` lists numbers that were unlinked on this reader and not given to anyone else. You may delete those fingerprints from the reader.
- **Never delete a fingerprint just because its number is missing from `members`**, and **never delete anything when the download fails** (no Wi-Fi, 500, bad JSON). Keep the last good copy.
- `401` wrong secret, `403` device switched off (show "Device disabled").
- The tap request (section 2) is still the one that counts. The list is only for the screen.

---

## 8b. Enrolling a new member's finger (REGISTER button)

When the front desk approves a new member's form, that person joins a **queue** on the server. At the reader, staff press **REGISTER**:

**Step 1: ask who is next.**
```
GET https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-enrollment
Headers: x-device-id, x-device-secret
Answer:  { "ok": true, "id": 23, "name": "Asha K", "waiting": 2, "recycled": false, "next_id": 23 }
```
- `id` is the number to enroll (1 to 999). `id: null` means nobody is waiting: show "Nobody waiting".
- Pressing REGISTER again before step 3 returns the **same person**. A claim nobody finishes in 10 minutes goes back to the queue.
- When all 999 numbers are used, the server reuses the number of the **longest-inactive member** (no plan for over 30 days, not a trainer, not inside). Then `recycled` is `true`.
- `409 no_free_id`: all 999 numbers are in use and nobody can be freed. Tell the owner.
- `next_id` is the same as `id` (kept for older firmware).

**Step 2: on the reader, delete whatever is stored at that number, then enroll the finger as that number.** Always delete first: the number may have belonged to someone else before.

**Step 3a: enrolling worked. Report it.**
```
POST https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-enrollment
Body:    { "user_id": 23 }
```
| Answer | Meaning |
|---|---|
| `200` `{"ok":true,"status":"LINKED"}` | The member can tap in now. |
| `200` `{"ok":true,"status":"ENROLLED"}` | Saved. It links by itself as soon as staff create the member's account. |
| `404` `not_reserved` | That number was not handed to this reader (or the 10 minutes ran out). Press REGISTER again. |
| `409` `enrolled_on_other_device` | Old flow only: the number was enrolled on a different reader. |

Reporting the same number twice is safe.

**Step 3b: enrolling failed or staff cancelled. Give the person back.**
```
POST https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-enrollment
Body:    { "user_id": 23, "action": "cancel" }
Answer:  { "ok": true, "status": "QUEUED" }      (404 not_claimed if nothing was waiting)
```
The person goes to the end of the queue and keeps their number. Delete the half-made fingerprint at that number.

The owner sees the queue in *Devices → Waiting for a fingerprint*, can cancel an entry, and can add an existing member (lost or new finger). An existing member keeps their old number.

**Try it with the pretend device:** `node scripts/esp32-mock.mjs register` (claims, pretends to enroll, confirms), `node scripts/esp32-mock.mjs cancel 23`, `node scripts/esp32-mock.mjs members`.

---

## 9. Example ESP32 code

`hardware/esp32_example.ino` is an example of the whole flow: taps, member list download, REGISTER. **It has not been run on a real ESP32 (UNTESTED)**; treat it as a starting point. It uses the ArduinoJson library. You must add the parts that talk to your fingerprint sensor.

The heart of it:
```cpp
http.begin(client, "https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-attendance-events");
http.addHeader("Content-Type", "application/json");
http.addHeader("x-device-id", DEVICE_ID);
http.addHeader("x-device-secret", DEVICE_SECRET);
int code = http.POST("{\"user_id\":\"7\"}");   // add ,"timestamp":<unix seconds> when you have the time
```
`code == 200` means the server has the tap. Anything else (or `-1` for no connection): keep it and retry later.

---

## 10. Test checklist

Do these in order. Check each result in the owner's app (*Attendance → Visits* and *Fingerprint log*).

1. ☐ Owner registered the device and gave you the Device ID and secret.
2. ☐ Owner linked a fingerprint number to a member.
3. ☐ From a computer (PowerShell above), one request returns `PROCESSED` / `ENTRY`.
4. ☐ Wait 11 seconds, send again: `EXIT`. The app shows the IN time, OUT time and duration.
5. ☐ Send a number nobody is linked to: `200` with `REJECTED` / `unknown_member_identifier`.
6. ☐ Use a wrong secret: `401`.
7. ☐ Now repeat 3 and 4 with a **real finger** on the real door.
8. ☐ Turn off Wi-Fi, tap, turn it back on: the tap arrives, once, with the right time (needs section 5).
9. ☐ Tap twice quickly: the second is ignored (`too_soon`).
10. ☐ Approve a test member in the app, press REGISTER: the reader shows their number and name. Enroll, then tap: `PROCESSED`.
11. ☐ Press REGISTER, then cancel: the person is back at the end of *Waiting for a fingerprint*, same number.
12. ☐ Reboot the reader with Wi-Fi off: it keeps its fingerprints and its last member list.

---

## 11. Questions we need you to answer

1. **Can the reader store a finger at a number we choose (1 to 999), and delete a single number?** The REGISTER flow needs both.
2. **Does the ESP32 know the real time** (NTP over Wi-Fi)? If yes, send `timestamp`.
3. **How many doors / readers?** Each needs its own Device ID and secret.
4. **Is there a separate "exit" reader**, or does the same reader do both IN and OUT? (Our server works with one reader using first-tap-in, next-tap-out. A separate exit reader can send `"event_type":"EXIT"` to force the direction.)
5. If you would rather send different field names, tell us. The server can be changed.

---

## 12. Pretend device (no hardware needed)

On a computer with Node installed, in the project folder:
```powershell
$env:DEVICE_ID = "door-1"
$env:DEVICE_SECRET = "<the secret>"
node scripts/esp32-mock.mjs
```
Type a fingerprint number and press Enter. First time = IN, wait 11 seconds, second time = OUT. Other commands: `tap 7`, `demo 7 8`, `old-entry 7 --hours 13` (shows the 12-hour auto sign-out), `members`, `register`, `cancel 23` and `heartbeat`.

Note: `register` really takes the next person off the queue and links their number. Use it only with a test member.

## v2 (22 Nov 2026): status letters, change lists, one-visit-a-day switch

Base: `https://lwefplxpreykiqqrttul.supabase.co/functions/v1`, headers `x-device-id`, `x-device-secret` on every call.

**Status letters** (members): `a` active, `b` blocked, `f` frozen, `e` expired. A member who has just registered and has no plan yet is `a`. **Trainers** are `a`, or `e` once the owner removes them.

**`multi`**: the owner's "more than one visit a day" switch, `1` allowed / `0` one visit a day. With `0` the server also refuses a second ENTRY on the same (device) date with reason `already_visited_today`.

**Every endpoint returns what changed** for this reader since its last call:
`"changes": [{ "id": 7, "name": "Asha K", "status": "e" }], "removed": [19], "multi": 1`.
Apply `changes` to the local DB, delete templates for ids in `removed`.

1. **Boot / full DB**: `GET /hardware-members` returns
   `{ ok, multi, count, members: [{ id, name, status, in, tlli }], removed }`.
   `in` is true when the person is inside now; `tlli` is the last login time `"YYYY-MM-DD HH:MM:SS"` (India time) or null. This resets the change list.
2. **Login (tap)**: `POST /hardware-attendance-events` with `{ "user_id": "7", "date": "2026-11-22", "time": "18:05:09" }` (the device's own clock, India time; seconds optional; `timestamp` still works). Reply: `{ ok, status, reason, event_type, multi, changes, removed }`.
3. **Registration**: `GET /hardware-enrollment` returns `{ ok, id, name, waiting, multi, changes, removed }`. The id (0 to 999) was given at approval; when all are used, the id of the member whose membership expired longest ago is reused (`recycled: true`, delete that template first). Then `POST /hardware-enrollment {"user_id": 23}` acknowledges; the person moves from the queue to the linked list and their status is `a`. `POST {"user_id": 23, "action": "cancel"}` puts them back in the queue. Members and trainers both register this way.
