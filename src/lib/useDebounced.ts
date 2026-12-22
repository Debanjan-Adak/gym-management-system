import { useEffect, useState } from 'react'

/** `value`, once it has stopped changing for `ms`. For searches that hit the server; the first value comes at once. */
export function useDebounced<T>(value: T, ms = 250) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return settled
}
