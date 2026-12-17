import fs from 'node:fs'
import path from 'node:path'

const GEOJSON_PATH = path.resolve(process.cwd(), 'public/natural-earth/ne_50m_admin_0_countries_lakes.geojson')
const raw = JSON.parse(fs.readFileSync(GEOJSON_PATH, 'utf8'))

function pickIso3(p) {
  const candidates = [p.ISO_A3, p.ADM0_A3, p.SOV_A3, p.SU_A3, p.GID_0, p.shapeGroup]
  for (const c of candidates) {
    if (c && c !== '-99' && /^[A-Za-z]{3}$/.test(String(c).trim())) {
      return String(c).trim().toUpperCase()
    }
  }
  return null
}

function pickName(p) {
  return String(p.NAME_LONG || p.NAME_EN || p.NAME || p.ADMIN || p.shapeName || '').trim()
}

const seen = new Map()
for (const f of raw.features) {
  const p = f.properties ?? {}
  const iso3 = pickIso3(p)
  if (!iso3) continue
  if (!seen.has(iso3)) seen.set(iso3, pickName(p))
}

const entries = Array.from(seen.entries()).sort(([a], [b]) => a.localeCompare(b))
console.log(`-- ${entries.length} entidades (ISO3 válido)`)
console.log(`-- Gerado em ${new Date().toISOString()}`)

for (const [iso3, name] of entries) {
  const esc = name.replace(/'/g, "''")
  console.log(`-- ${iso3}: ${name}`)
  console.log(`do $$`)
  console.log(`declare v_country_id int;`)
  console.log(`begin`)
  console.log(`  -- 1) já existe país com esse ISO3 via region.iso3?`)
  console.log(`  select r.country_id into v_country_id`)
  console.log(`  from public.regions r where r.iso3 = '${iso3}' limit 1;`)
  console.log(``)
  console.log(`  -- 2) se não, tenta achar país cujo slug termina em -${iso3}`)
  console.log(`  if v_country_id is null then`)
  console.log(`    select id into v_country_id from public.countries`)
  console.log(`    where slug ilike '%-${iso3}' limit 1;`)
  console.log(`  end if;`)
  console.log(``)
  console.log(`  -- 3) se ainda não, cria país`)
  console.log(`  if v_country_id is null then`)
  console.log(`    insert into public.countries (name, slug, flag_emoji, capital, color, is_active)`)
  console.log(`    values ('${esc}', 'country-${iso3}', '🏳️', 'Capital', '#64748b', false)`)
  console.log(`    returning id into v_country_id;`)
  console.log(`  end if;`)
  console.log(``)
  console.log(`  -- 4) garante 1 região com iso3 = ${iso3}`)
  console.log(`  if not exists (select 1 from public.regions where country_id = v_country_id and iso3 = '${iso3}') then`)
  console.log(`    if exists (select 1 from public.regions where country_id = v_country_id) then`)
  console.log(`      update public.regions set iso3 = '${iso3}'`)
  console.log(`      where country_id = v_country_id and (iso3 is null or iso3 = '');`)
  console.log(`    else`)
  console.log(`      insert into public.regions (country_id, name, iso3, biome, relief, is_coast, population)`)
  console.log(`      values (v_country_id, '${esc}', '${iso3}', 'pradarias', 'planicie', false, 3000);`)
  console.log(`    end if;`)
  console.log(`  end if;`)
  console.log(`end $$;`)
  console.log('')
}