// src/app/(auth)/layout.tsx
'use client'

const FLAGS = [
  '🇨🇦', '🇺🇸', '🇬🇧', '🇫🇷', '🇸🇪', '🇫🇮', '🇪🇸', '🇮🇸',
  '🇮🇪', '🇳🇴', '🇰🇷', '🇯🇵', '🇦🇺', '🇳🇿', '🇨🇿', '🇸🇮',
  '🇦🇹', '🇨🇭', '🇱🇺', '🇧🇪', '🇳🇱', '🇺🇾',
]

const BACKGROUND_ELEMENTS = FLAGS.map((flag, i) => ({
  id: i,
  flag,
  top: `${Math.random() * 100}%`,
  left: `${Math.random() * 100}%`,
  size: `${1.5 + Math.random() * 2.5}rem`,
  delay: `${Math.random() * 5}s`,
  animation: Math.random() > 0.8 ? 'bounce-fast' : 'float-fast',
}))

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main
      className="min-h-screen w-full flex items-start justify-center relative overflow-x-hidden overflow-y-auto"
      style={{
        background: 'linear-gradient(to right, #1e3a8a 0%, #000000 50%, #991b1b 100%)',
      }}
    >
      <style>{`
        @keyframes float-fast {
          0%, 100% { transform: translateY(0px); opacity: 0.4; }
          50% { transform: translateY(-15px); opacity: 0.8; }
        }
        @keyframes bounce-fast {
          0%, 100% { transform: translateY(0px); opacity: 0.6; }
          50% { transform: translateY(-25px); opacity: 1; }
        }
        .animate-float-fast { animation: float-fast 4s ease-in-out infinite; }
        .animate-bounce-fast { animation: bounce-fast 2s ease-in-out infinite; }
      `}</style>

      <div className="absolute inset-0 z-0 pointer-events-none">
        {BACKGROUND_ELEMENTS.map((el) => (
          <div
            key={el.id}
            className={el.animation === 'bounce-fast' ? 'animate-bounce-fast' : 'animate-float-fast'}
            style={{
              position: 'absolute',
              top: el.top,
              left: el.left,
              fontSize: el.size,
              animationDelay: el.delay,
              filter: 'drop-shadow(0px 4px 6px rgba(0,0,0,0.8))',
            }}
          >
            {el.flag}
          </div>
        ))}
      </div>

      <div className="absolute inset-0 z-0 bg-black/20 pointer-events-none" />

      {/*
        Importante: não usar max-w-md aqui.
        Este container envolve a página inteira de cadastro/login.
        O limite antigo deixava o mapa preso em uma coluna estreita.
      */}
      <div className="relative z-10 w-full max-w-[1920px] px-3 py-6 sm:px-6 lg:px-8 xl:px-10">
        {children}
      </div>
    </main>
  )
}
