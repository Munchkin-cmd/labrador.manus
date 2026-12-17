'use client'

import Header from '@/components/layout/Header'
import TangentBackground from '@/components/layout/TangentBackground'

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden transition-colors duration-300">
      <TangentBackground />

      <Header />

      <main
        className="relative flex-1 overflow-y-auto"
        style={{
          paddingTop: 'var(--header-height, 64px)',
        }}
      >
        <div className="mx-auto w-full max-w-5xl px-2 py-2">
          {children}
        </div>
      </main>
    </div>
  )
}