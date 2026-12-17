'use client'

const W = 800
const H = 800

function buildTangentPath(width: number, height: number): string {
  // Colunas verticais: cada coluna é um período (-π/2, π/2) da tangente.
  // A curva é desenhada de baixo para cima (y crescente em pixels = descendo na tela).
  // Como tan(x) → -∞ em -π/2+ e → +∞ em π/2-, a curva entra pela base da coluna
  // e sai pelo topo da mesma coluna; ao repetir a coluna, emenda sem salto.
  const columns = 4
  const colW = width / columns
  const step = 0.01
  const parts: string[] = []

  for (let c = 0; c < columns; c++) {
    const x0 = c * colW
    let started = false

    // percorre o período de -π/2+ε até π/2-ε
    for (let t = -Math.PI / 2 + 0.05; t < Math.PI / 2 - 0.05; t += step) {
      const y = Math.tan(t) // -∞ .. +∞
      // mapeia y para pixel: y=-∞ → base (height), y=+∞ → topo (0)
      // comprime com fator 6 para caber
      const py = height / 2 - (y / 6) * (height / 2)
      const px = x0 + ((t + Math.PI / 2) / Math.PI) * colW

      if (py < -height || py > height * 2) {
        started = false
        continue
      }
      parts.push(`${started ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`)
      started = true
    }
  }

  return parts.join(' ')
}

export default function TangentBackground() {
  const path = buildTangentPath(W, H)

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="absolute inset-0 bg-[#05070D]" />

      {/*
        Duas cópias idênticas empilhadas. A animação translada -50% (altura de
        UMA cópia). Como o padrão é verticalmente periódico (fim de uma cópia
        emenda no início da próxima), o loop é contínuo, sem salto.
      */}
      <div className="animate-tangent-flow absolute inset-0 flex flex-col">
        <svg
          width="100%"
          height="50%"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block w-full"
        >
          <path
            d={path}
            fill="none"
            stroke="#10B981"
            strokeOpacity="0.14"
            strokeWidth="1.5"
          />
        </svg>
        <svg
          width="100%"
          height="50%"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block w-full"
        >
          <path
            d={path}
            fill="none"
            stroke="#10B981"
            strokeOpacity="0.14"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(5,7,13,0.85)_100%)]" />
    </div>
  )
}