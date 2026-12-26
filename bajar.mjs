// Baja los precios de poe.ninja y los deja en precios.json. GitHub lo intenta cada media hora
// (.github/workflows/precios.yml), porque se salta muchas pasadas; solo pregunta si la última foto tiene casi 4 horas.
// Normas de su API (https://poe.ninja/docs/api): solo las direcciones de economía, despacio y diciendo qué programa es. Piden que los programas de
// escritorio no pregunten desde el PC de cada usuario, sino a través de un servidor propio: es lo que hace este repositorio.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import resumenes from './resumen.cjs'

const { ALVA, MARKET, resumen, toca, write } = resumenes
const BASE = 'https://poe.ninja/poe2/api/economy', PROGRAMA = 'poe2-price-snapshot/1.0 (one shared snapshot for a small hobby tool, every 4 hours)'
const espera = (ms) => new Promise((f) => setTimeout(f, ms))
async function baja(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': PROGRAMA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) })
    if (r.ok) return r.json()
    // si dice que no, no se insiste; si ha fallado su servidor, una vez más al rato
    if (r.status < 500 || i) throw new Error(`poe.ninja contesta ${r.status} en ${new URL(url).pathname}`)
    await espera(10_000)
  }
}

const prev = existsSync('precios.json') ? JSON.parse(readFileSync('precios.json', 'utf8')) : null
if (!toca(prev, new Date(), process.env.FORZAR === 'true')) { console.log(`La foto es del ${prev.at} a las ${prev.time} UTC: todavía vale.`); process.exit(0) }
const league = (await baja(`${BASE}/leagues`))?.[0]?.id
if (typeof league !== 'string' || !league) throw new Error('No sé qué liga es.')
const listas = {}
for (const t of [...ALVA, ...MARKET]) {
  await espera(1500)
  listas[t] = await baja(`${BASE}/${ALVA.includes(t) ? 'exchange/current' : 'stash/current/item'}/overview?league=${encodeURIComponent(league)}&type=${t}`)
}
// la fecha y la hora, en UTC
const ahora = new Date().toISOString(), lista = resumen(listas, { league, day: ahora.slice(0, 10), time: ahora.slice(11, 16), prev })
writeFileSync('precios.json', write(lista))
console.log(`${league}: ${lista.unique.length} únicos, ${lista.tablets.length} tablillas y ${Object.values(lista.alva).flat().length} materiales. 1 Divine = ${lista.rates.divine} Chaos`)
