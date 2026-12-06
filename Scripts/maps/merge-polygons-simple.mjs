#!/usr/bin/env node

/**
 * Une polígonos diretamente no GeoJSON.
 * Não usa Supabase, SQL, CSV ou tabela intermediária.
 * O arquivo original nunca é alterado.
 *
 * Execute:
 * node scripts/maps/merge-polygons-simple.mjs
 *
 * O resultado será:
 * public/geoboundaries/geoboundaries-cgaz-merged.geojson
 *
 * Para adicionar uma fusão, coloque os nomes das regiões no array MERGES.
 * O primeiro nome de cada grupo é o nome que permanecerá no mapa.
 */

import fs from 'node:fs'
import path from 'node:path'
import { featureCollection, union } from '@turf/turf'

const INPUT = 'public/geoboundaries/geoboundaries-cgaz-adm1-simplified.geojson'
const OUTPUT = 'public/geoboundaries/geoboundaries-cgaz-merged.geojson'

// Primeiro nome = região que permanece.
// Os nomes seguintes serão unidos a ela.
// Adicione ou remova grupos conforme desejar.
const MERGES = [
  // Russia — exemplos da primeira consolidação proposta:
  ['Krasnodar Krai', 'Adygea'],
  ['Altai Krai', 'Altai Republic'],
  ['Khabarovsk Krai', 'Amur Oblast', 'Jewish Autonomous Oblast'],
  ['Volgograd Oblast', 'Astrakhan Oblast', 'Kalmykia'],
  ['Tatarstan', 'Chuvashia'],
  ['North Ossetia–Alania', 'Ingushetia'],
  ['Vladimir Oblast', 'Ivanovo Oblast'],
  ['Stavropol Krai', 'Kabardino-Balkaria', 'Karachay-Cherkessia'],
  ['Tula Oblast', 'Kaluga Oblast'],
  ['Tomsk Oblast', 'Kemerovo Oblast'],
  ['Krasnoyarsk Krai', 'Khakassia'],
  ['Perm Krai', 'Kirov Oblast'],

  // Exemplos para outros países. Substitua pelos grupos desejados:
  // ['Região principal', 'Região absorvida', 'Outra região absorvida'],
]

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

function featureName(feature) {
  return String(feature.properties?.shapeName ?? '')
}

const source = JSON.parse(fs.readFileSync(INPUT, 'utf8'))

if (source.type !== 'FeatureCollection' || !Array.isArray(source.features)) {
  throw new Error('O arquivo de entrada não é um FeatureCollection válido.')
}

const featuresByName = new Map()
for (const feature of source.features) {
  if (!feature.geometry) continue
  featuresByName.set(normalize(featureName(feature)), feature)
}

const consumed = new Set()
const outputFeatures = []
const notFound = []
const duplicateRegions = []
let mergedGroups = 0
let mergedPolygons = 0

for (const group of MERGES) {
  const uniqueNames = [...new Set(group.map(normalize))]
  const groupFeatures = []

  for (const name of uniqueNames) {
    const feature = featuresByName.get(name)
    if (!feature) {
      notFound.push(group.find((item) => normalize(item) === name) ?? name)
      continue
    }
    if (consumed.has(name)) {
      duplicateRegions.push(featureName(feature))
      continue
    }
    groupFeatures.push(feature)
  }

  if (groupFeatures.length < 2) continue

  const merged = union(featureCollection(groupFeatures))
  if (!merged) {
    throw new Error(`Não foi possível unir o grupo: ${group.join(' + ')}`)
  }

  const keeper = groupFeatures[0]
  const properties = {
    ...(keeper.properties ?? {}),
    consolidated: true,
    consolidatedName: featureName(keeper),
    consolidatedFrom: groupFeatures.map(featureName),
  }

  outputFeatures.push({
    type: 'Feature',
    id: keeper.id,
    properties,
    geometry: merged.geometry,
  })

  for (const feature of groupFeatures) {
    consumed.add(normalize(featureName(feature)))
  }

  mergedGroups += 1
  mergedPolygons += groupFeatures.length - 1
}

for (const feature of source.features) {
  const name = normalize(featureName(feature))
  if (!consumed.has(name)) outputFeatures.push(feature)
}

const result = {
  ...source,
  name: 'geoboundaries-cgaz-merged',
  features: outputFeatures,
}

fs.mkdirSync(path.dirname(OUTPUT), { recursive: true })
fs.writeFileSync(OUTPUT, `${JSON.stringify(result)}\n`)

console.log(JSON.stringify({
  input: INPUT,
  output: OUTPUT,
  originalFeatures: source.features.length,
  finalFeatures: outputFeatures.length,
  mergedGroups,
  mergedPolygons,
  notFound,
  duplicateRegions,
}, null, 2))
