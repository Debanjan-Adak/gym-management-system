# Fingerprint door: complete guide

Everything needed to build, set up and test the fingerprint reader at the gym door. It covers the hardware, the four server endpoints, Postman and PowerShell commands, the ESP32 code and a test checklist.

```
Finger -> fingerprint sensor -> ESP32 -> Wi-Fi (HTTPS) -> Supabase Edge Functions -> database -> gym app
          stores templates       you build this               already built and deployed
```

The reader is simple:

- It keeps the fingerprints and a small local list: id, name and status.
- On a match it sends the **id plus its own date and time**.
- On REGISTER it asks the server which id to use, stores the finger there and confirms.
- **The server decides** IN or OUT, who may enter, and which id a new person gets.

Files in this folder:

| File | What it is |
|---|---|
| `README.md` | This guide |
| `esp32_example.ino` | ESP32 sketch covering the whole flow (Adafruit fingerprint library, offline queue, local DB). **Not yet run on a real board.** |
| `gym-door.postman_collection.json` | Postman collection with all calls (import it, section 12) |
| `../scripts/esp32-mock.mjs` | A pretend reader that runs on a computer with Node (section 14) |

---

## Contents

1. [Quick reference](#1-quick-reference)
2. [What the owner gives you](#2-what-the-owner-gives-you)
3. [Status letters, `multi`, `changes`, `removed`](#3-status-letters-multi-changes-removed)
4. [Endpoint 1: member list (boot)](#4-endpoint-1-member-list-boot)
5. [Endpoint 2: tap (finger matched)](#5-endpoint-2-tap-finger-matched)
6. [Endpoint 3: REGISTER (enroll a new finger)](#6-endpoint-3-register-enroll-a-new-finger)
7. [Endpoint 4: heartbeat](#7-endpoint-4-heartbeat)
8. [The whole registration journey](#8-the-whole-registration-journey)
9. [Hardware setup](#9-hardware-setup)
10. [ESP32 software setup](#10-esp32-software-setup)
11. [Offline, retries and the clock](#11-offline-retries-and-the-clock)
12. [Postman](#12-postman)
13. [PowerShell and curl](#13-powershell-and-curl)
14. [Pretend device (no hardware)](#14-pretend-device-no-hardware)
15. [Test checklist](#15-test-checklist)
16. [Troubleshooting](#16-troubleshooting)
17. [Security](#17-security)
18. [Where things live (for developers)](#18-where-things-live-for-developers)

---

## 1. Quick reference

Base URL: `https://lwefplxpreykiqqrttul.supabase.co/functions/v1`

Every call sends two headers:

```
x-device-id:      door-1
x-device-secret:  <secret shown once in the app>
content-type:     application/json      (POST only)
```

| # | When | Method and path | Body | Main reply fields |
|---|---|---|---|---|
| 1 | Boot, then hourly | `GET /hardware-members` | none | `members[]`, `multi`, `changes`, `removed` |
| 2 | Finger matched | `POST /hardware-attendance-events` | `{"user_id":"7","date":"2026-11-22","time":"18:05:09"}` | `status`, `event_type`, `reason`, `multi`, `changes`, `removed` |
| 3a | REGISTER pressed | `GET /hardware-enrollment` | none | `id`, `name`, `waiting`, `recycled`, `multi`, `changes`, `removed` |
| 3b | Finger stored (ACK) | `POST /hardware-enrollment` | `{"user_id":23}` | `status` (`LINKED`), `linked`, `multi`, `changes`, `removed` |
| 3c | Enroll failed | `POST /hardware-enrollment` | `{"user_id":23,"action":"cancel"}` | `status` (`QUEUED`), `multi`, `changes`, `removed` |
| 4 | Every 5 minutes | `POST /hardware-device-heartbeat` | `{}` or none | `multi`, `changes`, `removed` |

**Every 200 reply carries `multi`, `changes` and `removed`. Apply them every time** (section 3).

Common HTTP errors on every endpoint:

| Code | `error` | Meaning |
|---|---|---|
| 401 | `unauthorized` | Wrong or missing device id or secret |
| 403 | `device_inactive` | The owner turned this reader off, or revoked it |
| 405 | `method_not_allowed` | GET and POST mixed up |
| 500 | `server_error` | Server trouble: retry later |

---

## 2. What the owner gives you

In the app the owner opens **Owner → More → Fingerprint readers → Readers → Add reader**, enters a name and a device ID (for example `door-1`), and gets:

| What | Example | Notes |
|---|---|---|
| Base URL | `https://lwefplxpreykiqqrttul.supabase.co/functions/v1` | Same for every reader |
| Device ID | `door-1` | One per reader |
| Secret | 64 hex characters | **Shown once.** Like a password for this reader. Keep it out of git, screenshots and chat. |

Other controls on the same page:

| Where | What it does |
|---|---|
| Readers | Turn a reader **off** (it gets `403`; it can be turned on again), or **revoke** it (permanent; the secret stops working). |
| Waiting | The fingerprint queue: approved people waiting to put a finger on the reader. The owner can cancel an entry or add an existing member. |
| Linked fingerprints | Which id belongs to whom. Links an id by hand or unlinks one. |
| Settings → **More than one visit a day** | Sent to readers as `multi` (1 on, 0 off). |
| Settings → **Stop expired memberships at the door** | When on, taps by expired (`e`) or frozen (`f`) members are refused. When off, they are let in and logged. |

---

## 3. Status letters, `multi`, `changes`, `removed`

**Status letters**

| Letter | Members | Trainers |
|---|---|---|
| `a` | Active: a plan covers today. Also a new member with no plan yet. | Active trainer |
| `b` | Blocked: the account is suspended or archived | (not used) |
| `f` | Frozen: the plan is paused | (not used) |
| `e` | Expired: no plan covers today | Removed by the owner |

**`multi`**: `1` means people may come in more than once a day. `0` means one visit a day: a second ENTRY on the same date is refused with `already_visited_today`. Leaving (EXIT) is never refused.

**`changes`**: every id whose **name or status** changed since this reader's last call, including people newly linked to it:

```json
"changes": [ { "id": 7, "name": "Asha K", "status": "e" }, { "id": 23, "name": "Ravi S", "status": "a" } ]
```

Update (or add) these rows in the local DB.

**`removed`**: ids that no longer belong to anyone on this reader. Delete those templates from the sensor and the local DB.

```json
"removed": [ 19 ]
```

How the change list works:

- The server keeps one snapshot per reader. Each call compares now against that snapshot, returns the difference, then saves the new snapshot.
- So **each change is sent once**. If the reader loses a reply, run the full list again (endpoint 1); it brings everything back in step.
- `changes` is usually `[]`.

---

## 4. Endpoint 1: member list (boot)

Call it at boot, then every hour as a safety net. Changes arrive with every reply anyway.

```
GET {base}/hardware-members
```

Reply `200`:

```json
{
  "ok": true,
  "generated_at": "2026-11-22T12:35:10.123Z",
  "multi": 1,
  "count": 2,
  "members": [
    { "id": 7,  "name": "Asha K", "status": "a", "in": true,  "tlli": "2026-11-22 18:05:09" },
    { "id": 23, "name": "Ravi S", "status": "e", "in": false, "tlli": null }
  ],
  "changes": [],
  "removed": [ 19 ]
}
```

| Field | Meaning |
|---|---|
| `id` | Fingerprint slot, 0 to 999 |
| `name` | At most 24 characters. No phone numbers or emails are ever sent. |
| `status` | `a` / `b` / `f` / `e` (section 3) |
| `in` | `true` while the person is inside now |
| `tlli` | Time of the last login (entry), India time `YYYY-MM-DD HH:MM:SS`, or `null` |

Rules:

- **Replace the local DB** with `members`, then delete the templates listed in `removed`.
- **Never delete a template just because its id is missing from `members`.** Delete only ids in `removed`.
- **On any failure (no Wi-Fi, 500, bad JSON), keep the old local DB and delete nothing.**
- This call also resets the change list (section 3).

---

## 5. Endpoint 2: tap (finger matched)

```
POST {base}/hardware-attendance-events
{ "user_id": "7", "date": "2026-11-22", "time": "18:05:09" }
```

| Field | Required | Notes |
|---|---|---|
| `user_id` | yes | The slot the sensor matched. Text or number, so `"007"` and `7` are the same. |
| `date` + `time` | recommended | The **device's own clock in India time**: `YYYY-MM-DD` and `HH:MM:SS` (or `HH:MM`). The server records this time, not its own. |
| `timestamp` | alternative | Instead of date and time: Unix seconds or milliseconds as a **number**, or ISO text with a zone, such as `"2026-11-22T18:05:09+05:30"`. |
| `event_type` | no | `"ENTRY"` or `"EXIT"` to force the direction (only for a separate exit reader). |
| `event_id` | no | Your own UUID per tap, if the device has no clock (section 11). |

With no time at all, the server uses its own time.

**First tap = IN, next tap = OUT.**

Reply `200`, accepted:

```json
{ "ok": true, "status": "PROCESSED", "event_type": "ENTRY", "reason": null, "person": "MEMBER",
  "duplicate": false, "multi": 1, "changes": [], "removed": [] }
```

Reply `200`, refused (logged; **do not retry**):

```json
{ "ok": true, "status": "REJECTED", "reason": "membership_expired", "event_type": "ENTRY", ... }
```

| `reason` | Meaning | Suggested screen |
|---|---|---|
| `unknown_member_identifier` | Nobody is linked to this id | Not registered |
| `too_soon` | Same person again within 10 seconds (ignored on purpose) | nothing |
| `not_an_active_member_or_trainer` | Account blocked (`b`) or trainer removed | Blocked, see front desk |
| `membership_expired` | `e`, and *Stop expired memberships* is on | Membership expired |
| `membership_frozen` | `f`, and *Stop expired memberships* is on | Membership frozen |
| `already_visited_today` | `multi` is 0 and they already came in today | Already visited today |
| `already_inside`, `no_active_session`, `exit_before_entry` | Only when you force `event_type` | |

`person` is `MEMBER` or `TRAINER`. `duplicate: true` means the server already had this exact tap: treat it as success.

Other replies:

| Code | `error` | What to do |
|---|---|---|
| 400 | `invalid_json`, `invalid_fields` (`fields` lists which) | Fix the code. Don't retry. |
| 409 | `sequence_conflict` | Only if you send `sequence_number`. Don't. |
| 413 | `payload_too_large` | Body over 4 KB |
| 422 | `bad_timestamp` | The time is more than 5 minutes ahead, or more than 7 days old. Fix the clock. |
| 500 / no reply | | **Keep the tap and send it again later** (section 11). |

What the app does with taps:

- It shows IN, OUT and how long the person stayed.
- Members still inside are signed out automatically 12 hours after entering.
- Trainers are never auto-signed-out, and they are not counted in "people in the gym".
- Every tap, including refused ones, appears in the owner's **Attendance → Fingerprint log**.

---

## 6. Endpoint 3: REGISTER (enroll a new finger)

New people are put in the queue by the server after approval (section 8). The id is chosen **at approval** and is already reserved for them. At the reader, staff press **REGISTER**.

**3a. Ask who is next**

```
GET {base}/hardware-enrollment
```

```json
{ "ok": true, "id": 23, "name": "Ravi S", "waiting": 2, "recycled": false, "next_id": 23,
  "multi": 1, "changes": [], "removed": [] }
```

- `id` is the slot to use (0 to 999). `id: null` means nobody is waiting.
- Asking again before 3b returns the **same person**. A claim nobody finishes in **10 minutes** goes back to the queue.
- `waiting` counts the people behind this one.
- `recycled: true` means the id used to belong to the member whose membership expired the longest ago, because all 1000 ids were taken.
- `next_id` is the same as `id` (kept for older firmware).
- `409 no_free_id` means all 1000 ids are in use and nobody can be freed. Tell the owner.

**Then on the sensor: delete the template at `id` (always), and enroll the finger at `id`.**

**3b. Finger stored: ACK**

```
POST {base}/hardware-enrollment
{ "user_id": 23 }
```

```json
{ "ok": true, "status": "LINKED", "linked": true, "multi": 1,
  "changes": [ { "id": 23, "name": "Ravi S", "status": "a" } ], "removed": [] }
```

On ACK the server:

1. Creates the person's login from the form they filled in. If a login already exists for that email, it is reused.
2. Gives them the member or trainer role, and emails them a "set your password" link.
3. Links the finger and **removes them from the queue**.

They can tap in straight away. Their status is `a` and they appear in `changes`.

| Reply | Meaning |
|---|---|
| `200 status: "LINKED"` | Done |
| `200 status: "ENROLLED"` | The finger is saved but the person is **not linked yet**: taps will be refused. `reason` says why: `email_in_use` (that email already belongs to another registration: register them with their own email), `account_failed` (creating the login failed: staff press **Retry account**), `not_linked`, `not_ready`. Show "Not linked, see desk". |
| `404 not_reserved` | That id was not handed to this reader, or the 10 minutes ran out. Press REGISTER again. |
| `409 enrolled_on_other_device` | That id was enrolled on another reader |

Sending the same ACK twice is safe: the reply is still `LINKED`.

**3c. Enroll failed or cancelled**

```
POST {base}/hardware-enrollment
{ "user_id": 23, "action": "cancel" }
```

```json
{ "ok": true, "status": "QUEUED", "multi": 1, "changes": [], "removed": [] }
```

The person goes to the end of the queue and **keeps the id**. Delete any half-made template at that slot. `404 not_claimed` means nothing was waiting at that id.

**Queue states.** Table `public.fingerprint_enrollment_queue`, shown in the app under **Fingerprint readers → Waiting**:

| State | Meaning |
|---|---|
| `QUEUED` | Approved, waiting for REGISTER |
| `CLAIMED` | A reader called 3a and is enrolling (10-minute hold) |
| `ENROLLED` | Finger saved, login not created yet (rare: only when 3b's account step failed) |
| (row deleted) | Linked. The link lives in `public.member_device_mappings`. |

---

## 7. Endpoint 4: heartbeat

```
POST {base}/hardware-device-heartbeat
```

Reply: `{ "ok": true, "multi": 1, "changes": [], "removed": [] }`.

Send it every 5 minutes. The app shows the reader as "On" with its last-seen time. The heartbeat also delivers changes when nobody is tapping.

---

## 8. The whole registration journey

```
 Owner/reception             New person                 Server                       Reader
 ───────────────             ──────────                 ──────                       ──────
 Invitations → New invitation
 (Member or Trainer,
  how long the link works)
        │ QR code / link ──────► opens link, fills in
                                 their OWN details
                                 (name, email, phone…;
                                  trainers add experience)
                                        │ submit ─────► registration_requests
                                                        PENDING_REVIEW
 Registrations → Approve ─────────────────────────────► picks id 0-999 (lowest free,
 (trainers: owner only)                                 else longest-expired member)
                                                        → fingerprint_enrollment_queue
                                                          QUEUED
                                                                         REGISTER ◄── staff press
                                                        QUEUED → CLAIMED ◄── GET 3a ─────┤
                                                        reply id + name ──────────────►  delete slot,
                                                                                         enroll finger
                                                        creates login, role,  ◄── POST 3b ┤
                                                        password email,
                                                        links id, deletes queue row
                                                        reply LINKED + changes ───────►  saves id as "a"
                                 email: set password
                                 → logs into the app                                     tap → IN
```

No one types the person's details for them, and no account exists until the finger is saved.

---

## 9. Hardware setup

### 9.1 Parts

| Part | Notes |
|---|---|
| ESP32 dev board (ESP32-WROOM-32, "ESP32 Dev Module") | Wi-Fi, two hardware UARTs |
| UART optical fingerprint sensor: R307, R503, AS608 or another ZFM-family sensor | Must store templates **by slot number** and **delete one slot**. Capacity: see 9.4. |
| 16x2 I2C LCD or a 0.96" OLED (optional) | For name and messages. The sketch prints to Serial; plug your display into `showText()`. |
| REGISTER push button | Wired between a GPIO and GND |
| Relay module or MOSFET plus an electric lock (optional) | `RELAY_PIN` in the sketch |
| 5 V 2 A supply | The sensor draws up to about 120 mA, and the lock needs its own supply |

### 9.2 Wiring (sketch defaults)

| Sensor wire (R307 colours vary: check your datasheet) | ESP32 |
|---|---|
| VCC (3.3 V on R503/AS608; 5 V on most R307 boards) | 3V3 or 5V, per the sensor |
| GND | GND |
| TX | GPIO16 (RX2) |
| RX | GPIO17 (TX2) |
| R503 touch / wakeup (optional) | any input GPIO |

| Other | ESP32 |
|---|---|
| REGISTER button | GPIO0 to GND (the BOOT button on most boards works for testing) |
| Relay IN | GPIO23 |

The sensor UART runs at 57600 baud (the factory default).

### 9.3 Slot numbers

- Ids run **0 to 999**. The server never hands out an id outside that range.
- The Adafruit library stores at `storeModel(id)` and deletes with `deleteModel(id)`.
- **On most sensors slot 0 is valid, but some firmware starts at 1.** If yours cannot use 0, tell the owner and the server will skip 0.

### 9.4 Capacity (important)

The sensor must hold every id the server can hand out. Many cheap sensors hold only **162, 200 or 300** templates. The sketch prints `sensor capacity: N` at boot.

- If capacity is below 1000, tell us the number. The server's id range can be lowered to match, and the oldest expired ids are then recycled sooner.
- Buy a 1000-template model if the gym expects more members than the capacity.

---

## 10. ESP32 software setup

1. Install the **Arduino IDE 2.x**.
2. **Boards Manager**: install **"esp32" by Espressif Systems**. Select the board **ESP32 Dev Module** and the right COM port.
3. **Library Manager**: install **ArduinoJson** (v7, Benoit Blanchon) and **Adafruit Fingerprint Sensor Library**.
4. Open `hardware/esp32_example.ino` and fill in the settings at the top:
   ```cpp
   const char* WIFI_SSID     = "your-wifi";
   const char* WIFI_PASS     = "your-wifi-password";
   const char* DEVICE_ID     = "door-1";
   const char* DEVICE_SECRET = "<secret from the app>";
   ```
   Do not commit the real secret. Keep a local copy only, or move these lines into a `secrets.h` that is in `.gitignore`.
5. Tools → Partition scheme: **Default 4MB with spiffs**. The sketch stores the local DB and offline taps in LittleFS.
6. Upload, then open the Serial Monitor at **115200**. You should see the sensor capacity, then Wi-Fi, NTP and the member list.

What the sketch does:

| Part | Function |
|---|---|
| Boot: load the saved DB, connect Wi-Fi, set India time from NTP, download the full list, send the offline taps | `setup()` |
| Finger matched → send id, date and time → show a message and open the door; offline: decide from the local DB and keep the tap | `onFinger()`, `sendTap()` |
| Apply `multi`, `changes` and `removed` from every reply, and save to flash | `applySync()` |
| REGISTER → 3a → delete slot → enroll (two scans) → 3b, or 3c on failure | `registerNext()`, `enrollFinger()` |
| Heartbeat every 5 minutes, then flush offline taps | `loop()` |
| Full list every hour | `fetchMembers()` |

**HTTPS certificates.** `client.setInsecure()` is for testing only. For the real door:

1. Export the root certificate from Chrome: padlock → Certificate → the top certificate in the chain → Export (Base-64 PEM).
2. Paste it into the sketch as `const char* ROOT_CA = R"(-----BEGIN CERTIFICATE----- ... )";`.
3. Call `client.setCACert(ROOT_CA)` in `request()`.

---

## 11. Offline, retries and the clock

- **Clock.** Sync India time from NTP at boot: `configTzTime("IST-5:30", "pool.ntp.org")`. The server refuses times more than 5 minutes ahead (`422`). Taps up to **7 days old** are accepted.
- **No Wi-Fi.** Decide at the door from the local DB:
  - `a`: open
  - `b`: refuse
  - `e` / `f`: your choice; match the owner's *Stop expired memberships* switch
- **Keep each offline tap** as id + date + time. Send them in order when Wi-Fi returns, and delete a tap only after a `200`.
- **Re-sending is safe** when the date and time are the same. The server recognises the same person at the same second as the same tap (`duplicate: true`), so a lost reply never flips IN to OUT.
- **No clock at all?** Send `"event_id": "<uuid>"` per tap and reuse it on retries. Without a time or `event_id`, never retry automatically after a lost reply.
- **Do not retry** `200 REJECTED`, `400`, `401`, `403` or `422`. **Do retry** `500` and network errors.
- **Lost ACK on REGISTER.** The finger is stored, so send the same `{"user_id":id}` again later; repeating is safe. If the 10 minutes pass first, the person returns to the queue: press REGISTER and enroll again.

---

## 12. Postman

1. Postman → **Import** → choose `hardware/gym-door.postman_collection.json`.
2. Open the collection → **Variables** and set:
   | Variable | Value |
   |---|---|
   | `base_url` | `https://lwefplxpreykiqqrttul.supabase.co/functions/v1` (already filled) |
   | `device_id` | your device ID, for example `door-1` |
   | `device_secret` | the secret (put it in **Current value** only, so it is not synced) |
   | `fp_id` | the id to tap; **3a** fills it in automatically |
3. Save. Every request already has the two headers. The collection fills `{{ist_date}}` and `{{ist_time}}` with the current India time before each request.

Requests:

| Request | Method | URL | Body (raw, JSON) |
|---|---|---|---|
| 1. Members | GET | `{{base_url}}/hardware-members` | none |
| 2. Tap | POST | `{{base_url}}/hardware-attendance-events` | `{ "user_id": "{{fp_id}}", "date": "{{ist_date}}", "time": "{{ist_time}}" }` |
| 3a. REGISTER: who is next | GET | `{{base_url}}/hardware-enrollment` | none (sets `fp_id`) |
| 3b. REGISTER: ACK | POST | `{{base_url}}/hardware-enrollment` | `{ "user_id": {{fp_id}} }` |
| 3c. REGISTER: cancel | POST | `{{base_url}}/hardware-enrollment` | `{ "user_id": {{fp_id}}, "action": "cancel" }` |
| 4. Heartbeat | POST | `{{base_url}}/hardware-device-heartbeat` | `{}` |

Headers on each (already in the collection):

```
x-device-id:      {{device_id}}
x-device-secret:  {{device_secret}}
Content-Type:     application/json
```

Building it by hand instead: create the same requests with **Body → raw → JSON**.

**Full run in Postman:**

1. In the app, create a member invitation and fill in the form from the link. Then approve it under Registrations.
2. **1. Members**: note the list.
3. **3a**: you get the new person's `id` and `name`, and `fp_id` is set.
4. **3b**: `LINKED`, and `changes` contains the person with status `a`. They have left **Waiting** in the app and received a set-password email.
5. **2. Tap**: `PROCESSED` / `ENTRY`. Wait 11 seconds, then **2. Tap** again: `EXIT`.
6. In the app: **Attendance** shows the visit, and the **Fingerprint log** shows both taps.

---

## 13. PowerShell and curl

**PowerShell.** Set these once per window. The secret and the headers must be set in the **same** window.

```powershell
$B = "https://lwefplxpreykiqqrttul.supabase.co/functions/v1"
$env:DEVICE_SECRET = "<secret>"
$H = @{ "x-device-id" = "door-1"; "x-device-secret" = $env:DEVICE_SECRET }
$now = (Get-Date).ToUniversalTime().AddHours(5.5)
```

```powershell
# 1. Members
Invoke-RestMethod "$B/hardware-members" -Headers $H | ConvertTo-Json -Depth 6

# 2. Tap id 7 with the device date and time
$body = @{ user_id = "7"; date = $now.ToString("yyyy-MM-dd"); time = $now.ToString("HH:mm:ss") } | ConvertTo-Json
Invoke-RestMethod "$B/hardware-attendance-events" -Method Post -Headers $H -ContentType "application/json" -Body $body | ConvertTo-Json -Depth 6

# 3a. REGISTER: who is next
$next = Invoke-RestMethod "$B/hardware-enrollment" -Headers $H; $next | ConvertTo-Json -Depth 6

# 3b. ACK
Invoke-RestMethod "$B/hardware-enrollment" -Method Post -Headers $H -ContentType "application/json" -Body (@{ user_id = $next.id } | ConvertTo-Json) | ConvertTo-Json -Depth 6

# 3c. Cancel
Invoke-RestMethod "$B/hardware-enrollment" -Method Post -Headers $H -ContentType "application/json" -Body (@{ user_id = $next.id; action = "cancel" } | ConvertTo-Json) | ConvertTo-Json -Depth 6

# 4. Heartbeat
Invoke-RestMethod "$B/hardware-device-heartbeat" -Method Post -Headers $H -ContentType "application/json" -Body "{}" | ConvertTo-Json -Depth 6
```

PowerShell turns non-200 replies into errors. To see the code and body:

```powershell
try { Invoke-RestMethod "$B/hardware-members" -Headers @{ "x-device-id"="door-1"; "x-device-secret"="wrong" } }
catch { $_.Exception.Response.StatusCode.value__; $_.ErrorDetails.Message }
```

**curl** (macOS, Linux, Git Bash):

```bash
B=https://lwefplxpreykiqqrttul.supabase.co/functions/v1
H=(-H "x-device-id: door-1" -H "x-device-secret: $DEVICE_SECRET" -H "content-type: application/json")
curl -s "${H[@]}" $B/hardware-members
curl -s "${H[@]}" -X POST $B/hardware-attendance-events -d '{"user_id":"7","date":"2026-11-22","time":"18:05:09"}'
curl -s "${H[@]}" $B/hardware-enrollment
curl -s "${H[@]}" -X POST $B/hardware-enrollment -d '{"user_id":23}'
curl -s "${H[@]}" -X POST $B/hardware-enrollment -d '{"user_id":23,"action":"cancel"}'
curl -s "${H[@]}" -X POST $B/hardware-device-heartbeat -d '{}'
```

---

## 14. Pretend device (no hardware)

Needs Node 18+. Run it in the project folder:

```powershell
$env:DEVICE_ID = "door-1"
$env:DEVICE_SECRET = "<secret>"
$env:SUPABASE_URL = "https://lwefplxpreykiqqrttul.supabase.co"
node scripts/esp32-mock.mjs
```

| Command | Does |
|---|---|
| (none) | Interactive: type an id and press Enter to tap. A blank line quits. |
| `tap 7` | One tap, with the current India date and time |
| `demo 7 8` | Each id taps in, waits 11 seconds, then taps out |
| `old-entry 7 --hours 13` | An entry 13 hours ago, to see the 12-hour auto sign-out |
| `members` | The full list with status letters |
| `register` | REGISTER → pretend enroll → ACK. **Really links the person and creates their login.** Use a test member only. |
| `next` | REGISTER without enrolling. The claim holds for 10 minutes. |
| `enroll 23` | ACK for id 23 |
| `cancel 23` | Put id 23 back in the queue |
| `heartbeat` | Heartbeat |

---

## 15. Test checklist

Check each result in the app: **Attendance**, the **Fingerprint log**, and **Fingerprint readers → Waiting / Linked fingerprints**.

1. ☐ The owner added the reader, and you have the device ID and secret.
2. ☐ Postman **1. Members** returns `200` with `ok: true`.
3. ☐ A wrong secret returns `401`.
4. ☐ Invite a test member, fill in the form from the link, approve it: the person appears in **Waiting** with an id.
5. ☐ **3a** returns that id and name. **3b** returns `LINKED`, with the person in `changes` as `a`. They leave **Waiting** and get the set-password email.
6. ☐ **2. Tap** returns `PROCESSED`/`ENTRY`. After 11 seconds it returns `EXIT`. Attendance shows the IN time, OUT time and duration.
7. ☐ Two taps within 10 seconds: the second returns `too_soon`.
8. ☐ Tap an id nobody has: `REJECTED` / `unknown_member_identifier`.
9. ☐ Turn **More than one visit a day** off: the next call returns `multi: 0`, and a second entry today returns `already_visited_today`.
10. ☐ Suspend the test member in the app: the next reply lists them in `changes` with `b`.
11. ☐ **3a** then **3c**: the person is back in **Waiting** with the same id.
12. ☐ Turn the reader off in the app: every call returns `403`. Turn it back on.
13. ☐ **On the real board**: enroll with REGISTER, tap a real finger, see Welcome and the door open.
14. ☐ Wi-Fi off, tap, Wi-Fi on: the tap arrives once, with the original time.
15. ☐ Reboot with Wi-Fi off: the fingerprints and the local DB are still there.

---

## 16. Troubleshooting

| Symptom | Check |
|---|---|
| `401` | The device ID is spelled exactly as in the app, and the secret has no spaces. PowerShell: `$H` was built **after** setting `$env:DEVICE_SECRET` in the same window. |
| `403` | The reader is off or revoked in **Fingerprint readers → Readers** |
| `422 bad_timestamp` | The device clock: NTP not synced, or UTC sent as if it were India time |
| `unknown_member_identifier` for a real person | The id is not linked: see **Linked fingerprints**. Or the finger was enrolled at a different slot than the server gave. |
| 3a returns `id: null` but someone shows in Waiting | Their row is `CLAIMED` by another reader or an earlier call. It releases after 10 minutes, or the owner cancels it. |
| 3b returns `404 not_reserved` | More than 10 minutes passed since 3a, or a different reader claimed it. Press REGISTER again. |
| 3b returns `ENROLLED`, not `LINKED` | Creating the login failed (often a bad email). Staff press **Retry account** in Registrations. |
| The person got no set-password email | Supabase Auth email limits, or the Redirect URLs in Supabase are not set to the app's address. They can use **Forgot password** on the login page. |
| `Sensor not found` | Swap TX and RX, check power and the baud rate (57600) |
| `storeModel` fails | The id is above the sensor's capacity (9.4) |

---

## 17. Security

- HTTPS only. Use a pinned root certificate in production (section 10).
- The secret goes only in the `x-device-secret` header. Never put it in a URL, in logs or in git. The server stores only its SHA-256 hash.
- One secret per reader. If a secret leaks, **revoke** that reader in the app and add it again to get a new secret. **The `door-1` secret was shared in chat during testing: revoke it and create a new one before going live.**
- The reader never sends fingerprint images or templates, only slot numbers.
- The reader never talks to the database directly. These four endpoints are the only way in.

---

## 18. Where things live (for developers)

| Piece | Location |
|---|---|
| Edge Functions | `supabase/functions/hardware-members`, `hardware-attendance-events`, `hardware-enrollment`, `hardware-device-heartbeat` (deployed with **Verify JWT off**; they check the device headers themselves) |
| Tap logic | `public.process_attendance_event` |
| Change lists | `public.device_changes`, `private.device_take_changes`, table `public.device_member_snapshot` |
| Status letter | `private.device_status_letter` |
| Member list | `public.device_member_list`, `private.device_rows` |
| Queue | table `public.fingerprint_enrollment_queue`; `claim_next_enrollment`, `confirm_fingerprint_enrollment`, `release_enrollment_claim`, `private.link_enrollment_entry` |
| Links | table `public.member_device_mappings` |
| `multi` switch | `public.device_settings.allow_multiple_entries`; `get_multiple_entries` / `set_multiple_entries` |
| Readers | table `public.devices` (secret stored as `credential_hash`) |
| Login created at ACK | `provision()` in `supabase/functions/hardware-enrollment/index.ts` |
| Migrations | `supabase/migrations/20261122100000_hardware_v2_changes_and_ids.sql` and the files after it |
