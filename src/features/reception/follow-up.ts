type Ending = { member_user_id: string; member_name: string | null; member_phone: string | null; plan_name: string | null; end_date: string }
type Due = { member_user_id: string; member_name: string | null; member_phone: string | null; invoice_number: string; balance: number; due_on: string }

export type FollowUp = {
  id: string; name: string; phone: string | null
  /** What they owe over all their unpaid bills, and the earliest day one is due. */
  owes: { amount: number; bills: string[]; dueOn: string } | null
  /** Their plan that ends first. */
  plan: { name: string | null; endsOn: string } | null
}

/** One row a person: who owes money and whose plan is ending, the most urgent day first. */
export function followUps(ending: Ending[], dues: Due[]): FollowUp[] {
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
      dueOn: p.owes && p.owes.dueOn < d.due_on ? p.owes.dueOn : d.due_on,
    }
  }
  for (const s of ending) {
    const p = person(s.member_user_id, s.member_name, s.member_phone)
    if (!p.plan || s.end_date < p.plan.endsOn) p.plan = { name: s.plan_name, endsOn: s.end_date }
  }
  const first = (p: FollowUp) => [p.owes?.dueOn, p.plan?.endsOn].filter((d) => d !== undefined).sort()[0]
  return [...people.values()].sort((a, b) => first(a).localeCompare(first(b)))
}
