/** Active members with no photo, newest first. `joined` gives each one's sign-up time. */
export function missingPhoto<T extends { user_id: string; member_class: string; avatar_path: string | null }>(rows: readonly T[], joined: Map<string, string>): T[] {
  return rows
    .filter((m) => m.member_class === 'ACTIVE' && !m.avatar_path)
    .sort((a, b) => (joined.get(b.user_id) ?? '').localeCompare(joined.get(a.user_id) ?? ''))
}

/** Who to photograph after `current`: the one below, else the top of the list; null when nobody else is left. */
export function nextAfter(ids: string[], current: string): string | null {
  const at = ids.indexOf(current)
  return [...ids.slice(at + 1), ...ids.slice(0, at + 1)].find((id) => id !== current) ?? null
}

/** A photo held until what it belongs to is saved. It is uploaded once, kept for the next try, and the upload is
 *  removed when another photo takes its place. */
export function keptUpload(upload: (blob: Blob, target: string) => Promise<string>, remove: (key: string) => unknown) {
  let blob: Blob | null = null
  let key: string | null = null
  return {
    set(next: Blob | null) {
      if (key) void remove(key)
      blob = next
      key = null
    },
    /** Saved: the upload is in use now and must not be removed. */
    used() {
      blob = null
      key = null
    },
    async key(target = '') {
      if (!blob) throw new Error('No photo taken')
      return (key ??= await upload(blob, target))
    },
  }
}
