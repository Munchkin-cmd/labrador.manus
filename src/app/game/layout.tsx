'use client'

// src/app/game/layout.tsx
import Header from '@/components/layout/Header'
import TangentBackground from '@/components/layout/TangentBackground'

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden transition-colors duration-300">
      {/* Fundo tangente (fixo, z-0) */}
      <TangentBackground />

      {/* Header fixo (z-50) */}
      <Header />

      {/* Conteúdo acima da tangente */}
      <main
        className="relative z-10 flex-1 overflow-y-auto"
        style={{
          paddingTop: 'var(--header-height, 64px)',
        }}
      >
        <div className="mx-auto w-full max-w-[960px] px-2 md:px-3 py-2">
          {children}
        </div>
      </main>
    </div>
  )
}