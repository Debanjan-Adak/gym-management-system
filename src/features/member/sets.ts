/** "4 x 8", or "3 sets" when no reps were given. */
export const setsText = ({ sets, reps }: { sets: number | null; reps: string | null }) =>
  !sets ? '' : reps ? `${sets} x ${reps}` : `${sets} ${sets === 1 ? 'set' : 'sets'}`
