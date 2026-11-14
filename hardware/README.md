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

`user_id` is **whatever number the fingerprint reader gives you for the finger that matched** (as text or as a number, both work).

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
| `already_inside`, `no_active_session`, `exit_before_entry` | Only appear if you force a direction (not recommended). |

---

## 4. What the gym app does with it (so you know what to expect)

- **First tap** of a person → IN. **Next tap** → OUT. The app shows the times and how long they stayed.
- **Two taps within 10 seconds** by the same person → the second is ignored.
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
- To add a person: enrol their finger on the reader (this is done on the device) and note the number it gives them.
- Then the owner links that **number to the member** in the app: *More → Attendance and devices → Devices → Link fingerprints*. Until then, taps show as "Fingerprint not linked to a member".
- If the reader numbers fingers 1, 2, 3… per user, send that number as `user_id`.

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

## 8b. Enrolling a new member's finger

When someone joins, the registration form shows them a **fingerprint ID** (for example 23). Your reader enrolls their finger under that number, then tells the server. The server never allocates the same number twice, even when several people register at the same time.

**Step 1: find out which ID to enroll (optional but recommended).** Ask the server for the next waiting number:
```
GET https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-enrollment
Headers: x-device-id, x-device-secret
Answer:  { "ok": true, "next_id": 23, "waiting": 2 }      (next_id is null when nobody is waiting)
```
If the reader lets you choose the ID when enrolling, use the one the member's form shows (or `next_id`). If two people register at once, the form's number is the safe one to use, because it is the one the member was told.

**Step 2: after enrolling, report it.**
```
POST https://lwefplxpreykiqqrttul.supabase.co/functions/v1/hardware-enrollment
Headers: x-device-id, x-device-secret, content-type: application/json
Body:    { "user_id": "23" }
```

| Answer | Meaning |
|---|---|
| `200` `{"ok":true,"status":"ENROLLED"}` | Saved. It links to the member automatically when staff approve and create the account. |
| `200` `{"ok":true,"status":"LINKED"}` | The account already existed, so the finger is linked to the member right now. |
| `404` `not_reserved` | No form handed out that number. Do not enroll numbers the form did not show. |
| `409` `enrolled_on_other_device` | That number was already enrolled on a different reader. |
| `401` / `403` | Wrong secret / device switched off. |

Reporting the same number twice is safe. Numbers are never reused, so a member who never gets approved simply leaves a gap in the sequence.

**Try it with the pretend device:** `node scripts/esp32-mock.mjs next` and `node scripts/esp32-mock.mjs enroll 23`.

---

## 9. Example ESP32 code

`hardware/esp32_example.ino` is a short example of the sending part. **It has not been run on a real ESP32**; treat it as a starting point. You must add the part that reads your fingerprint sensor.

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

---

## 11. Questions we need you to answer

1. **What does the reader return for a matched finger?** (a number? what range?) We use that as `user_id`.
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
Type a fingerprint number and press Enter. First time = IN, wait 11 seconds, second time = OUT. Other commands: `tap 7`, `demo 7 8`, `old-entry 7 --hours 13` (shows the 12-hour auto sign-out) and `heartbeat`.
