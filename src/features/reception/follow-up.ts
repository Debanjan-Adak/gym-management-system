type Ending = { member_user_id: string; member_name: string | null; member_phone: string | null; plan_name: string | null; end_date: string }
type Due = { member_user_id: string; member_name: string | null; member_phone: string | null; invoice_id: string; invoice_number: string; balance: number; due_on: string }

export type FollowUp = {
  id: string; name: string; phone: string | null
  /** What they owe over all their unpaid bills, and the earliest day one is due. */
  owes: { amount: number; bills: string[]; dueOn: string; /** Set when there is only one bill. */ billId: string | null } | null
  /** Their plan that ends first. */
  plan: { name: string | null; endsOn: string } | null
}

/** Whose plan is ending and who owes money, one row a person in each list, the most urgent day first. Someone in both
 *  carries both facts in both, so one message can cover them. */
export function followUps(ending: Ending[], dues: Due[]) {
  const people = new Map<string, FollowUp>()
  const person = (id: string, name: string | null, phone: string | null) => {
    const p = people.get(id) ?? { id, name: name ?? 'Member', phone, owes: null, plan: null }
    people.set(id, p)
    return p
  }
  for (const d of dues) {
    const p = person(d.member_user_id, d.member_name, d.member_phone)
    p.owes = {
      amount: (p.owes?.amount ?? 0) + Number(d.balance),
      bills: [...(p.owes?.bills ?? []), d.invoice_number],
      billId: p.owes ? null : d.invoice_id,
      dueOn: p.owes && p.owes.dueOn < d.due_on ? p.owes.dueOn : d.due_on,
    }
  }
  for (const s of ending) {
    const p = person(s.member_user_id, s.member_name, s.member_phone)
    if (!p.plan || s.end_date < p.plan.endsOn) p.plan = { name: s.plan_name, endsOn: s.end_date }
  }
  const by = (day: (p: FollowUp) => string | undefined) => [...people.values()].filter(day).sort((a, b) => day(a)!.localeCompare(day(b)!))
  return { plans: by((p) => p.plan?.endsOn), money: by((p) => p.owes?.dueOn) }
}
