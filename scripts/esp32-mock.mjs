#!/usr/bin/env node
// ESP32 + fingerprint reader MOCK. Behaves like the real device: every "tap" sends one HTTP request with the
// person's id on the device. First tap = IN, next tap = OUT. The server decides; this script only sends taps.
//
// Setup (once): in the app, Owner > More > Attendance and devices > Devices: register a device, copy its secret,
// and link some fingerprint ids to members. Then:
//
//   DEVICE_ID=gym-door-1 DEVICE_SECRET=xxxxxxxx node scripts/esp32-mock.mjs
//
// The Supabase URL is read from SUPABASE_URL, or VITE_SUPABASE_URL in .env.local.
//
// Commands:
//   (no command)                    interactive: type a fingerprint id + Enter = one tap. Blank line quits.
//   tap <id> [--time ISO] [--type ENTRY|EXIT]   send one tap
//   demo <id> <id> ...              each person taps in, then out
//   old-entry <id> [--hours 13]     tap IN as if it happened N hours ago (to see the 12-hour auto-exit)
//   members                         download the full member list (id, status a/b/f/e, inside, last tap)
//   register                        press REGISTER: take the next person from the queue, pretend to enroll, confirm.
//                                   This really links the id. Use it only with a test member.
//   next                            press REGISTER but stop before enrolling (the claim stays for 10 minutes)
//   enroll <id>                     tell the server "I enrolled a finger as this ID"
//   cancel <id>                     enrolling failed: put the person back at the end of the queue (keeps the id)
//   heartbeat                       send a heartbeat
//   Any command also accepts:  --url <base>  --device <id>  --secret <secret>

import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout, argv, env, exit } from 'node:process'

function arg(name) {
  const i = argv.indexOf(`--${name}`)
  return i > -1 ? argv[i + 1] : undefined
}

function readEnvLocal() {
  try {
    const line = readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).find((l) => l.startsWith('VITE_SUPABASE_URL='))
    return line?.split('=')[1]?.trim()
  } catch {
    return undefined
  }
}

const BASE = (arg('url') ?? env.SUPABASE_URL ?? readEnvLocal() ?? '').replace(/\/$/, '')
const DEVICE_ID = arg('device') ?? env.DEVICE_ID
const SECRET = arg('secret') ?? env.DEVICE_SECRET

if (!BASE || !DEVICE_ID || !SECRET) {
  console.error('Missing settings. Provide DEVICE_ID and DEVICE_SECRET (env or --device / --secret), and SUPABASE_URL (or .env.local).')
  exit(1)
}

const headers = { 'content-type': 'application/json', 'x-device-id': DEVICE_ID, 'x-device-secret': SECRET }
const clock = () => new Date().toLocaleTimeString('en-IN', { hour12: false })

async function send(path, body, method = 'POST') {
  try {
    const res = await fetch(`${BASE}/functions/v1/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
    return { http: res.status, data: await res.json().catch(() => ({})) }
  } catch (e) {
    return { http: 0, data: { error: `network: ${e.message}` } }
  }
}

function describe({ http, data }) {
  if (http === 0) return `no connection (${data.error}). A real device would keep the tap and retry.`
  if (data.ok && data.status === 'PROCESSED') {
    const dir = data.event_type === 'ENTRY' ? 'IN  ✓' : 'OUT ✓'
    return `${dir}${data.person === 'TRAINER' ? ' (trainer)' : ''}${data.duplicate ? '  (already received)' : ''}  changes=${JSON.stringify(data.changes ?? [])} multi=${data.multi}`
  }
  if (data.ok) return `REJECTED: ${data.reason}${data.duplicate ? ' (already received)' : ''}`
  return `ERROR ${http}: ${data.error}${data.fields ? ' ' + data.fields.join(',') : ''}`
}

async function tap(userId, { time, type } = {}) {
  const body = { user_id: String(userId) }
  if (time) body.timestamp = time
  else {
    // Like the real reader: the device clock in India time.
    const ist = new Date(Date.now() + 5.5 * 3_600_000).toISOString()
    body.date = ist.slice(0, 10)
    body.time = ist.slice(11, 19)
  }
  if (type) body.event_type = type
  const r = await send('hardware-attendance-events', body)
  console.log(`[${clock()}] tap user=${userId} -> HTTP ${r.http}  ${describe(r)}`)
  return r
}

const [cmd, ...rest] = argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'))

async function main() {
  if (cmd === 'tap') {
    if (!rest[0]) return console.error('Usage: tap <id> [--time ISO] [--type ENTRY|EXIT]')
    await tap(rest[0], { time: arg('time'), type: arg('type') })
  } else if (cmd === 'demo') {
    if (!rest.length) return console.error('Usage: demo <id> <id> ...')
    for (const id of rest) await tap(id)
    console.log('...people leave...')
    await new Promise((r) => setTimeout(r, 11_000)) // longer than the server's 10-second double-tap guard
    for (const id of rest) await tap(id)
  } else if (cmd === 'old-entry') {
    if (!rest[0]) return console.error('Usage: old-entry <id> [--hours 13]')
    const hours = Number(arg('hours') ?? 13)
    await tap(rest[0], { time: new Date(Date.now() - hours * 3_600_000).toISOString() })
    console.log(`Entered ${hours}h ago. After the next tap, heartbeat or the 5-minute sweep, this visit auto-closes at 12h.`)
    console.log(`Sending a heartbeat now to trigger the sweep...`)
    console.log('heartbeat ->', (await send('hardware-device-heartbeat')).http)
  } else if (cmd === 'members') {
    const r = await send('hardware-members', undefined, 'GET')
    if (!r.data.ok) return console.log(`[${clock()}] members -> HTTP ${r.http} ${JSON.stringify(r.data)}`)
    console.log(`[${clock()}] members -> ${r.data.count} linked, more than one visit a day: ${r.data.multi ? 'yes (1)' : 'no (0)'}`)
    for (const m of r.data.members) console.log(`  ${String(m.id).padStart(3)}  ${m.status}  ${m.in ? 'IN ' : '   '} ${m.name.padEnd(24)} ${m.tlli ?? ''}`)
    if (r.data.removed?.length) console.log(`  delete from reader: ${r.data.removed.join(', ')}`)
  } else if (cmd === 'register') {
    const claim = await send('hardware-enrollment', undefined, 'GET')
    console.log(`[${clock()}] REGISTER -> HTTP ${claim.http} ${JSON.stringify(claim.data)}`)
    if (!claim.data.ok || claim.data.id == null) return
    console.log(`  screen: ID ${claim.data.id}  ${claim.data.name}${claim.data.recycled ? '  (recycled id)' : ''}`)
    console.log(`  deleteModel(${claim.data.id}) ... enroll finger ... done`)
    const r = await send('hardware-enrollment', { user_id: claim.data.id })
    console.log(`[${clock()}] confirm ${claim.data.id} -> HTTP ${r.http} ${JSON.stringify(r.data)}`)
  } else if (cmd === 'cancel') {
    if (!rest[0]) return console.error('Usage: cancel <id>')
    const r = await send('hardware-enrollment', { user_id: Number(rest[0]), action: 'cancel' })
    console.log(`[${clock()}] cancel ${rest[0]} -> HTTP ${r.http} ${JSON.stringify(r.data)}`)
  } else if (cmd === 'next') {
    const r = await send('hardware-enrollment', undefined, 'GET')
    console.log(`[${clock()}] next -> HTTP ${r.http} ${JSON.stringify(r.data)}`)
  } else if (cmd === 'enroll') {
    if (!rest[0]) return console.error('Usage: enroll <id>')
    const r = await send('hardware-enrollment', { user_id: String(rest[0]) })
    console.log(`[${clock()}] enroll ${rest[0]} -> HTTP ${r.http} ${JSON.stringify(r.data)}`)
  } else if (cmd === 'heartbeat') {
    const r = await send('hardware-device-heartbeat')
    console.log(`[${clock()}] heartbeat -> HTTP ${r.http} ${JSON.stringify(r.data)}`)
  } else {
    console.log(`ESP32 mock ready. Device "${DEVICE_ID}" -> ${BASE}`)
    console.log('Type a fingerprint id and press Enter to tap. First tap = IN, next tap = OUT. Blank line quits.\n')
    const rl = createInterface({ input: stdin, output: stdout, prompt: 'place finger (id)> ' })
    let closed = false
    rl.on('close', () => (closed = true))
    rl.prompt()
    for await (const line of rl) {
      const id = line.trim()
      if (!id) break
      await tap(id)
      if (!closed) rl.prompt() // input may already have ended (piped use)
    }
    if (!closed) rl.close()
  }
}

main().catch((e) => {
  console.error(e)
  exit(1)
})
