'use client'

import Header from '@/components/layout/Header'
import FireworksBackground from '@/components/layout/FireworksBackground'
import GameTour from '@/components//tour/GameTour'

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden transition-colors duration-300">
      <FireworksBackground />
      <Header />
      <main
        className="relative z-10 flex-1 overflow-y-auto"
        style={{ paddingTop: 'var(--header-height, 64px)' }}
      >
        <div className="mx-auto w-full max-w-[960px] px-2 md:px-3 py-2">
          {children}
        </div>
      </main>
      <GameTour />
    </div>
  )
}