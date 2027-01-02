import { normalizeIndianPhone } from '@/lib/contact'
import type { Database } from '@/lib/supabase/database.types'

// The gym's "Member Fitness Assessment & Health Profile" (pages 1 and 2 of the paper form) as data. One list drives the
// sign-up steps, the profile cards and the edit sheets, so a question is added or reworded in one place.
// Column names and allowed values match public.member_health_profiles and its checks.

export type HealthRow = Database['public']['Tables']['member_health_profiles']['Row']
export type SectionId = 'about' | 'medical' | 'lifestyle' | 'goals' | 'body' | 'tests'

type Opt = { value: string; label: string }
export type Question =
  & { key: string; label: string; hint?: string; required?: boolean; showIf?: (v: FormValues) => boolean; signup?: false }
  & (
    | { kind: 'text' | 'textarea'; max: number; placeholder?: string }
    | { kind: 'phone' }
    | { kind: 'date' }
    | { kind: 'number'; unit: string; min: number; max: number; step?: number; integer?: boolean }
    | { kind: 'bp' }
    | { kind: 'choice'; options: Opt[] }
    | { kind: 'multi'; options: Opt[]; none?: string; /** Short headings over a long list: heading and the values under it. Display only. */ groups?: [string, string[]][] }
    // A yes/no answer stored as a boolean.
    | { kind: 'yesno' }
    // Yes/no, then the details when yes: stored as text, null = no.
    | { kind: 'yesdetail'; placeholder?: string }
  )

/** Form state: text inputs as strings, chips as string arrays, yes/no as 'yes' | 'no' | '' (not answered). */
export type FormValues = Record<string, string | string[] | boolean>

const opts = (pairs: [string, string][]): Opt[] => pairs.map(([value, label]) => ({ value, label }))

export const CONDITIONS = opts([['BP', 'Blood pressure'], ['DIABETES', 'Diabetes'], ['THYROID', 'Thyroid'], ['HEART', 'Heart'], ['ASTHMA', 'Asthma'], ['OTHER', 'Other']])
export const GOALS = opts([
  ['FAT_LOSS', 'Fat loss'], ['MUSCLE_GAIN', 'Muscle gain'], ['RECOMP', 'Body recomposition'], ['STRENGTH', 'Strength'],
  ['ENDURANCE', 'Endurance'], ['MOBILITY', 'Flexibility and mobility'], ['GENERAL', 'General fitness'],
  ['ATHLETIC', 'Athletic performance'], ['WEIGHT_GAIN', 'Weight gain'],
])

const GOAL_GROUPS: [string, string[]][] = [
  ['Body', ['FAT_LOSS', 'MUSCLE_GAIN', 'RECOMP', 'WEIGHT_GAIN']],
  ['Strength and stamina', ['STRENGTH', 'ENDURANCE', 'ATHLETIC']],
  ['Health', ['MOBILITY', 'GENERAL']],
]

const cm = (key: string, label: string, min: number, max: number): Question => ({ key, label, kind: 'number', unit: 'cm', min, max, step: 0.1, signup: false })

export const SECTIONS: { id: SectionId; title: string; staffOnly?: boolean; questions: Question[] }[] = [
  {
    id: 'about',
    title: 'About you',
    questions: [
      { key: 'occupation', label: 'Occupation', kind: 'text', max: 100, required: true, placeholder: 'e.g. Teacher, Student, Business' },
      { key: 'emergency_name', label: 'Emergency contact name', kind: 'text', max: 100, required: true },
      { key: 'emergency_phone', label: 'Emergency contact number', kind: 'phone', required: true },
      { key: 'joining_date', label: 'Joining date', kind: 'date', required: true },
      { key: 'trainer_preference', label: 'Trainer you want (optional)', kind: 'text', max: 100 },
      {
        key: 'training_experience', label: 'Training experience (optional)', kind: 'choice',
        options: opts([['NONE', 'None'], ['UNDER_6M', 'Under 6 months'], ['6_12M', '6 to 12 months'], ['1_3Y', '1 to 3 years'], ['3Y_PLUS', 'Over 3 years']]),
      },
    ],
  },
  {
    id: 'medical',
    title: 'Health screening',
    questions: [
      { key: 'medical_conditions', label: 'Medical conditions', kind: 'multi', options: CONDITIONS, none: 'None', required: true },
      { key: 'medical_other', label: 'Which other condition?', kind: 'text', max: 300, required: true, showIf: (v) => (v.medical_conditions as string[]).includes('OTHER') },
      { key: 'medication', label: 'Do you take any medication?', kind: 'yesdetail', required: true, placeholder: 'Which medicines?' },
      { key: 'exercise_restrictions', label: 'Any exercise restrictions?', kind: 'yesdetail', required: true, placeholder: 'What should you avoid?' },
      { key: 'previous_surgery', label: 'Any previous surgery?', kind: 'yesdetail', required: true, placeholder: 'What and when?' },
      { key: 'injury_history', label: 'Any past injuries?', kind: 'yesdetail', required: true, placeholder: 'What and when?' },
      { key: 'joint_pain', label: 'Joint, back or knee pain?', kind: 'yesdetail', required: true, placeholder: 'Where, and when does it hurt?' },
      { key: 'allergies', label: 'Allergies or other health concerns?', kind: 'yesdetail', required: true, placeholder: 'Which?' },
      { key: 'under_medical_supervision', label: 'Are you under medical supervision?', kind: 'yesno', required: true },
      { key: 'medical_clearance', label: 'Do you have a doctor’s clearance to exercise?', kind: 'yesno', required: true },
    ],
  },
  {
    id: 'lifestyle',
    title: 'Lifestyle',
    questions: [
      { key: 'sleep_hours', label: 'Sleep per night', kind: 'number', unit: 'hours', min: 0, max: 24, step: 0.5, required: true },
      { key: 'sleep_quality', label: 'Sleep quality', kind: 'choice', options: opts([['GOOD', 'Good'], ['AVERAGE', 'Average'], ['POOR', 'Poor']]), required: true },
      { key: 'water_litres', label: 'Water per day', kind: 'number', unit: 'litres', min: 0, max: 15, step: 0.5, required: true },
      { key: 'stress', label: 'Stress', kind: 'choice', options: opts([['LOW', 'Low'], ['MODERATE', 'Moderate'], ['HIGH', 'High']]), required: true },
      { key: 'activity', label: 'Daily activity', kind: 'choice', options: opts([['SEDENTARY', 'Mostly sitting'], ['MODERATE', 'Moderate'], ['ACTIVE', 'Active']]), required: true },
      { key: 'smoking', label: 'Do you smoke?', kind: 'yesno', required: true },
      { key: 'alcohol', label: 'Do you drink alcohol?', kind: 'yesno', required: true },
      { key: 'diet', label: 'Diet', kind: 'choice', options: opts([['VEG', 'Veg'], ['EGG', 'Veg with eggs'], ['NON_VEG', 'Non-veg'], ['VEGAN', 'Vegan'], ['OTHER', 'Other']]), required: true },
      { key: 'diet_other', label: 'Which diet?', kind: 'text', max: 100, required: true, showIf: (v) => v.diet === 'OTHER' },
      { key: 'sports', label: 'Sports you play (optional)', kind: 'text', max: 200, placeholder: 'e.g. Football, Badminton' },
    ],
  },
  {
    id: 'goals',
    title: 'Fitness goals',
    questions: [
      { key: 'goals', label: 'What do you want from the gym?', hint: 'Pick all that apply', kind: 'multi', options: GOALS, groups: GOAL_GROUPS, required: true },
      { key: 'target_weight_kg', label: 'Target weight (optional)', kind: 'number', unit: 'kg', min: 20, max: 300, step: 0.1 },
      { key: 'goal_timeline', label: 'By when? (optional)', kind: 'text', max: 100, placeholder: 'e.g. 6 months' },
      { key: 'expectations', label: 'What do you expect from us? (optional)', kind: 'textarea', max: 500 },
    ],
  },
  {
    id: 'body',
    title: 'Body composition',
    questions: [
      { key: 'height_cm', label: 'Height', kind: 'number', unit: 'cm', min: 90, max: 250, step: 0.1, required: true },
      { key: 'weight_kg', label: 'Weight', kind: 'number', unit: 'kg', min: 20, max: 300, step: 0.1, required: true },
      { key: 'body_fat_pct', label: 'Body fat (optional)', hint: 'Leave empty if you don’t know. The gym can measure it.', kind: 'number', unit: '%', min: 2, max: 70, step: 0.1 },
      { key: 'muscle_mass_kg', label: 'Muscle mass', kind: 'number', unit: 'kg', min: 5, max: 150, step: 0.1, signup: false },
      { key: 'body_water_pct', label: 'Body water', kind: 'number', unit: '%', min: 20, max: 80, step: 0.1, signup: false },
      { key: 'visceral_fat', label: 'Visceral fat', kind: 'number', unit: 'level', min: 1, max: 60, step: 0.5, signup: false },
      { key: 'resting_pulse', label: 'Resting pulse', kind: 'number', unit: 'bpm', min: 30, max: 200, integer: true, signup: false },
      { key: 'blood_pressure', label: 'Blood pressure', kind: 'bp', signup: false },
      cm('waist_cm', 'Waist', 30, 250), cm('abdomen_cm', 'Abdomen', 30, 250), cm('hip_cm', 'Hip', 30, 250),
      cm('chest_cm', 'Chest', 30, 250), cm('shoulder_cm', 'Shoulder', 30, 250),
      cm('right_arm_cm', 'Right arm', 10, 80), cm('left_arm_cm', 'Left arm', 10, 80),
      cm('right_thigh_cm', 'Right thigh', 20, 120), cm('left_thigh_cm', 'Left thigh', 20, 120),
      cm('right_calf_cm', 'Right calf', 15, 80), cm('left_calf_cm', 'Left calf', 15, 80),
    ],
  },
  {
    id: 'tests',
    title: 'Fitness tests',
    staffOnly: true,
    questions: [
      { key: 'test_cardio', label: 'Cardio test (step or walk)', kind: 'text', max: 300 },
      { key: 'test_pushup', label: 'Push-ups / muscular endurance', kind: 'text', max: 300 },
      { key: 'test_plank', label: 'Plank hold', kind: 'text', max: 300 },
      { key: 'test_squat', label: 'Squat pattern / movement quality', kind: 'text', max: 300 },
      { key: 'test_flexibility', label: 'Flexibility (sit and reach)', kind: 'text', max: 300 },
      { key: 'test_mobility', label: 'Shoulder and hip mobility', kind: 'text', max: 300 },
      { key: 'test_balance', label: 'Balance and posture', kind: 'text', max: 300 },
    ],
  },
]

export const section = (id: SectionId) => SECTIONS.find((s) => s.id === id)!
export const signupQuestions = (id: SectionId) => section(id).questions.filter((q) => q.signup !== false)

/** The questions in short groups, at most seven at a time: the steps of the first fill, and the parts of an edit window. */
export const GROUPS: { title: string; section: SectionId; keys: string[] }[] = [
  { title: 'About you', section: 'about', keys: ['occupation', 'joining_date', 'trainer_preference', 'training_experience'] },
  { title: 'Emergency contact', section: 'about', keys: ['emergency_name', 'emergency_phone'] },
  { title: 'Medical', section: 'medical', keys: ['medical_conditions', 'medical_other', 'medication', 'allergies', 'under_medical_supervision', 'medical_clearance'] },
  { title: 'Injuries', section: 'medical', keys: ['exercise_restrictions', 'previous_surgery', 'injury_history', 'joint_pain'] },
  { title: 'Daily life', section: 'lifestyle', keys: ['sleep_hours', 'sleep_quality', 'water_litres', 'stress', 'activity'] },
  { title: 'Food and habits', section: 'lifestyle', keys: ['diet', 'diet_other', 'smoking', 'alcohol', 'sports'] },
  { title: 'Goals', section: 'goals', keys: ['goals', 'target_weight_kg', 'goal_timeline', 'expectations'] },
  { title: 'Body', section: 'body', keys: ['height_cm', 'weight_kg', 'body_fat_pct', 'muscle_mass_kg', 'body_water_pct', 'visceral_fat'] },
  { title: 'Pulse and pressure', section: 'body', keys: ['resting_pulse', 'blood_pressure'] },
  { title: 'Middle and chest', section: 'body', keys: ['waist_cm', 'abdomen_cm', 'hip_cm', 'chest_cm', 'shoulder_cm'] },
  { title: 'Arms and legs', section: 'body', keys: ['right_arm_cm', 'left_arm_cm', 'right_thigh_cm', 'left_thigh_cm', 'right_calf_cm', 'left_calf_cm'] },
  { title: 'Fitness tests', section: 'tests', keys: ['test_cardio', 'test_pushup', 'test_plank', 'test_squat', 'test_flexibility', 'test_mobility', 'test_balance'] },
]
export const groupQuestions = (g: (typeof GROUPS)[number]) => g.keys.map((k) => section(g.section).questions.find((q) => q.key === k)!)

export const DECLARATION =
  'I confirm that the information provided is accurate to the best of my knowledge. I agree to inform my trainer about any changes in health, injuries, pain or medical conditions before participating in exercise. I understand exercise involves physical effort and that tests may be modified or stopped based on readiness or symptoms.'

const visible = (q: Question, v: FormValues) => !q.showIf || q.showIf(v)

/** Empty form values for a set of questions (yes/no unanswered, joining date today). */
/** The answers that may wait in this browser while a sign-up is filled in: the "about" ones. Health answers never do. */
export function storable(values: FormValues): FormValues {
  const plain = new Set(section('about').questions.map((q) => q.key))
  return Object.fromEntries(Object.entries(values).filter(([k]) => plain.has(k.replace(/__yn$/, ''))))
}

export function emptyValues(questions: Question[]): FormValues {
  const v: FormValues = {}
  for (const q of questions) {
    if (q.kind === 'multi') v[q.key] = []
    else if (q.kind === 'yesdetail') { v[q.key] = ''; v[`${q.key}__yn`] = '' }
    else if (q.kind === 'date') v[q.key] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
    else v[q.key] = ''
  }
  return v
}

/** A saved row as form values. A saved empty multi (conditions) reads as "None" picked. */
export function rowToValues(row: HealthRow, questions: Question[]): FormValues {
  const r = row as unknown as Record<string, unknown>
  const v: FormValues = {}
  for (const q of questions) {
    const x = r[q.key]
    if (q.kind === 'multi') v[q.key] = Array.isArray(x) && x.length ? (x as string[]) : q.none ? ['NONE'] : []
    else if (q.kind === 'yesdetail') { v[q.key] = (x as string | null) ?? ''; v[`${q.key}__yn`] = x ? 'yes' : 'no' }
    else if (q.kind === 'yesno') v[q.key] = x === true ? 'yes' : x === false ? 'no' : ''
    else if (q.kind === 'phone') v[q.key] = typeof x === 'string' ? x.replace(/^\+91/, '') : ''
    else v[q.key] = x == null ? '' : String(x)
  }
  return v
}

/** Errors by key for the questions shown; empty when the answers can be saved. */
export function validate(questions: Question[], v: FormValues): Record<string, string> {
  const e: Record<string, string> = {}
  for (const q of questions) {
    if (!visible(q, v)) continue
    const raw = v[q.key]
    const s = typeof raw === 'string' ? raw.trim() : ''
    switch (q.kind) {
      case 'multi':
        if (q.required && (raw as string[]).length === 0) e[q.key] = q.none ? `Pick one, or ${q.none}` : 'Pick at least one'
        break
      case 'yesno':
        if (q.required && !raw) e[q.key] = 'Answer yes or no'
        break
      case 'yesdetail': {
        const yn = v[`${q.key}__yn`]
        if (q.required && !yn) e[q.key] = 'Answer yes or no'
        else if (yn === 'yes' && !s) e[q.key] = 'Add the details'
        else if (s.length > 300) e[q.key] = 'Keep it under 300 characters'
        break
      }
      case 'choice':
        if (q.required && !s) e[q.key] = 'Pick one'
        break
      case 'phone':
        if (!s) { if (q.required) e[q.key] = 'Enter a 10-digit mobile number' }
        else if (!normalizeIndianPhone(s)) e[q.key] = 'Enter a 10-digit mobile number'
        break
      case 'date':
        if (q.required && !/^\d{4}-\d{2}-\d{2}$/.test(s)) e[q.key] = 'Pick a date'
        break
      case 'number': {
        if (!s) { if (q.required) e[q.key] = `Enter your ${q.label.toLowerCase()}`; break }
        const n = Number(s)
        if (!Number.isFinite(n) || n < q.min || n > q.max || (q.integer && !Number.isInteger(n))) e[q.key] = `Enter ${q.min} to ${q.max} ${q.unit}`
        break
      }
      case 'bp':
        if (s && !/^\d{2,3}\/\d{2,3}$/.test(s)) e[q.key] = 'Write it like 120/80'
        break
      default:
        if (q.required && !s) e[q.key] = q.label.endsWith('?') ? 'Write it in' : `Enter the ${q.label.toLowerCase()}`
        else if (s.length > q.max) e[q.key] = `Keep it under ${q.max} characters`
    }
  }
  return e
}

/** Form values as columns for save_health_profile. Hidden follow-ups are cleared. */
export function toPayload(questions: Question[], v: FormValues): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const q of questions) {
    const raw = v[q.key]
    const s = typeof raw === 'string' ? raw.trim() : ''
    if (!visible(q, v)) { out[q.key] = null; continue }
    switch (q.kind) {
      case 'multi': out[q.key] = (raw as string[]).filter((x) => x !== 'NONE'); break
      case 'yesno': out[q.key] = raw === 'yes' ? true : raw === 'no' ? false : null; break
      case 'yesdetail': out[q.key] = v[`${q.key}__yn`] === 'yes' && s ? s : null; break
      case 'phone': out[q.key] = s ? normalizeIndianPhone(s) : null; break
      case 'number': out[q.key] = s ? Number(s) : null; break
      default: out[q.key] = s || null
    }
  }
  return out
}

/** How a saved answer reads on the profile; null when not given. */
export function display(q: Question, row: HealthRow): string | null {
  const x = (row as unknown as Record<string, unknown>)[q.key]
  const label = (o: Opt[], val: unknown) => o.find((p) => p.value === val)?.label ?? String(val)
  switch (q.kind) {
    case 'multi': return Array.isArray(x) && x.length ? x.map((i) => label(q.options, i)).join(', ') : q.none ?? null
    case 'yesno': return x === true ? 'Yes' : x === false ? 'No' : null
    case 'yesdetail': return x ? `Yes: ${x}` : 'No'
    case 'choice': return x ? label(q.options, x) : null
    case 'number': return x == null ? null : `${Number(x)} ${q.unit}`
    case 'phone': return typeof x === 'string' ? x.replace(/^\+91/, '+91 ') : null
    case 'date': return typeof x === 'string' ? new Date(`${x}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : null
    default: return (x as string | null) || null
  }
}

/** Short warning words for staff: conditions and every "yes" in the screening. */
export function healthFlags(row: HealthRow): string[] {
  const f = row.medical_conditions.map((c) => (c === 'OTHER' ? row.medical_other || 'Other condition' : CONDITIONS.find((o) => o.value === c)?.label ?? c))
  if (row.medication) f.push('Medication')
  if (row.exercise_restrictions) f.push('Exercise restrictions')
  if (row.previous_surgery) f.push('Past surgery')
  if (row.injury_history) f.push('Past injury')
  if (row.joint_pain) f.push('Joint pain')
  if (row.allergies) f.push('Allergies')
  if (row.under_medical_supervision) f.push('Under medical supervision')
  return f
}

/** WHO adult BMI bands. */
export function bmiBand(bmi: number): { label: string; tone: 'good' | 'warn' | 'bad' } {
  if (bmi < 18.5) return { label: 'Underweight', tone: 'warn' }
  if (bmi < 25) return { label: 'Healthy range', tone: 'good' }
  if (bmi < 30) return { label: 'Overweight', tone: 'warn' }
  return { label: 'Obese', tone: 'bad' }
}
