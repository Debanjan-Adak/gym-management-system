import type { ReactNode } from 'react'

export function FullScreenMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4">
      <h1 className="text-3xl font-black">{title}</h1>
      {children}
    </main>
  )
}
