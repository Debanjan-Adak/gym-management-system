import { useMemo, useState } from 'react'
import { useDirectory, useStaff } from '../api'
import type { StaffDay } from '../staff-api'
import { DaySheet, roleName } from '../StaffPage'
import { AttendanceDay } from './AttendanceDay'

/** Trainers and front desk for one day, on the Attendance page: who came, when, and who is late or missing. */
export function TeamAttendance() {
  const staff = useStaff()
  const directory = useDirectory()
  const [correcting, setCorrecting] = useState<{ userId: string; day: StaffDay } | null>(null)
  const people = useMemo(() => {
    const roles = new Map<string, string[]>()
    for (const r of staff.data ?? []) if (r.role !== 'OWNER' && r.status === 'ACTIVE') roles.set(r.user_id, [...(roles.get(r.user_id) ?? []), roleName(r.role)])
    return [...roles].map(([user_id, names]) => {
      const p = directory.data?.get(user_id)
      return { user_id, name: p?.full_name ?? p?.email ?? 'Staff', email: p?.email ?? null, phone: p?.phone ?? null, roles: names.join(', ') }
    })
  }, [staff.data, directory.data])
  if (staff.data && people.length === 0) return <p className="text-base text-muted-foreground">No trainers or front desk yet</p>
  return (
    <>
      <AttendanceDay people={people} tiles={false} onCorrect={(userId, day) => setCorrecting({ userId, day })} />
      {correcting && <DaySheet userId={correcting.userId} day={correcting.day} onClose={() => setCorrecting(null)} />}
    </>
  )
}
