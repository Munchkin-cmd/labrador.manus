import fs from 'node:fs'
import path from 'node:path'
import { simplify } from '@turf/simplify'

const input = path.resolve('data/maps/geoboundaries/geoboundaries-cgaz-adm1.geojson')
const output = path.resolve('data/maps/geoboundaries/geoboundaries-cgaz-adm1-simplified.geojson')
const tolerance = Number(process.env.MAP_SIMPLIFY_TOLERANCE || '0.01')

if (!fs.existsSync(input)) {
  throw new Error(`Arquivo de entrada não encontrado: ${input}`)
}

console.log(`Lendo ${input}`)
const source = JSON.parse(fs.readFileSync(input, 'utf8'))
if (source.type !== 'FeatureCollection' || !Array.isArray(source.features)) {
  throw new Error('O arquivo não é uma FeatureCollection GeoJSON válida.')
}

const features = source.features.map((feature, index) => {
  if (!feature.geometry) {
    throw new Error(`Feição ${index} não possui geometria.`)
  }

  const properties = feature.properties ?? {}
  const reduced = {
    type: 'Feature',
    properties: {
      shapeGroup: properties.shapeGroup ?? null,
      shapeID: properties.shapeID ?? null,
      shapeName: properties.shapeName ?? `ADM1-${index + 1}`,
      shapeType: properties.shapeType ?? 'ADM1',
    },
    geometry: feature.geometry,
  }

  const simplified = simplify(reduced, {
    tolerance,
    highQuality: false,
    mutate: false,
  })

  return simplified
})

const result = {
  type: 'FeatureCollection',
  features,
}

fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, JSON.stringify(result))

const inputBytes = fs.statSync(input).size
const outputBytes = fs.statSync(output).size
console.log(`Feições preservadas: ${features.length}`)
console.log(`Tolerância: ${tolerance}°`)
console.log(`Entrada: ${(inputBytes / 1024 / 1024).toFixed(2)} MB`)
console.log(`Saída: ${(outputBytes / 1024 / 1024).toFixed(2)} MB`)
console.log(`Arquivo: ${output}`)
