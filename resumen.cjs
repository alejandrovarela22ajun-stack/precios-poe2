// De las listas de poe.ninja a una sola, corta. Todo va en Chaos, que es lo que menos se mueve: el Exalted pierde valor cada día.

/** Lo que se cambia con Alva (Currency Exchange) y lo que se vende en el Market, con los nombres que usa su API (poe.ninja/docs/api). */
const ALVA = ['Currency', 'Fragments', 'Abyss', 'UncutGems', 'LineageSupportGems', 'Essences', 'SoulCores', 'Idols', 'Runes', 'Ritual', 'Expedition', 'Delirium', 'Breach', 'Verisium', 'Forgemarks']
const MARKET = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories', 'UniqueFlasks', 'UniqueCharms', 'UniqueJewels', 'UniqueSanctumRelics', 'UniqueTablets', 'PrecursorTablets']

const round = (n, digits = 3) => (n ? Number(n.toPrecision(digits)) : 0)
const pct = (n) => (Number.isFinite(n) ? Math.round(n) : null)
/** Cuántos días se recuerda el cambio entre Chaos y Exalted. */
const DAYS = 60

/** Los últimos 7 días de una moneda, en Divine: la gráfica viene en % sobre el primero, y el último es el precio de ahora. */
function week(line) {
  const d = line.sparkline?.data ?? [], last = d.at(-1)
  return d.map((x) => (x === null || last === null ? null : (line.primaryValue * (100 + x)) / (100 + last)))
}
const before = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10) }

/**
 * `lists`: { Currency: {core, lines, items}, UniqueWeapons: {core, lines}, … }. `prev`: el resumen anterior, o null.
 * Lanza un error, y así no se guarda nada, si falta una lista o si algo no cuadra.
 */
function resumen(lists, { league, day, time, prev = null }) {
  const missing = [...ALVA, ...MARKET].filter((t) => !lists[t]?.lines?.length)
  if (missing.length) throw new Error(`Faltan listas: ${missing.join(', ')}`)
  const core = lists.Currency.core, divine = core.rates?.chaos
  if (core.primary !== 'divine' || !(divine > 1)) throw new Error('El cambio del Divine no cuadra.')
  const chaos = (primary) => round(primary * divine)

  const codes = lists.Currency.lines.map((l) => [l.id, chaos(l.primaryValue)]).filter(([, v]) => v > 0)
  const rates = { ...Object.fromEntries(codes), chaos: 1, divine: round(divine, 4) }
  if (!(rates.exalted > 0)) throw new Error('Falta el Exalted.')
  // con cuatro cifras: de aquí sale el cambio de cada día
  rates.exalted = round(divine / core.rates.exalted, 4)

  // el cambio de cada día, sacado de las dos gráficas: sirve para pasar a hoy un precio que se copió hace días
  const line = (id) => lists.Currency.lines.find((l) => l.id === id), c = week(line('chaos')), e = week(line('exalted'))
  const days = prev?.league === league ? { ...prev.days } : {}
  c.forEach((v, i) => { if (v && e[i]) days[before(day, c.length - 1 - i)] = round(v / e[i], 4) })
  days[day] = round(1 / rates.exalted, 4)

  const alva = Object.fromEntries(ALVA.map((t) => {
    const names = new Map([...lists[t].core.items, ...lists[t].items].map((i) => [i.id, i.name]))
    const rows = lists[t].lines.filter((l) => l.primaryValue > 0 && names.has(l.id)).map((l) => [names.get(l.id), chaos(l.primaryValue), Math.round(l.volumePrimaryValue / l.primaryValue), pct(l.sparkline?.totalChange)])
    return [t, rows.sort((a, b) => a[0].localeCompare(b[0], 'en'))]
  }))
  const rows = (types) => types.flatMap((t) => lists[t].lines).filter((l) => l.primaryValue > 0)
  const unique = rows(MARKET.filter((t) => t !== 'PrecursorTablets')).map((l) => [l.name, l.baseType, chaos(l.primaryValue), l.listingCount, pct(l.sparkLine?.totalChange)]).sort((a, b) => `${a[0]}|${a[1]}`.localeCompare(`${b[0]}|${b[1]}`, 'en'))
  const tablets = rows(['PrecursorTablets']).map((l) => [l.baseType, l.variant, chaos(l.primaryValue), l.listingCount, pct(l.sparkLine?.totalChange)]).sort((a, b) => `${a[0]}|${a[1]}`.localeCompare(`${b[0]}|${b[1]}`, 'en'))

  const out = { at: day, time, league, rates, days: Object.fromEntries(Object.entries(days).sort().slice(-DAYS)), alva, unique, tablets }
  // si de una vez a otra desaparece la mitad de algo, es que la página ha cambiado: mejor quedarse con lo de antes
  if (prev?.league === league) for (const [k, now, old] of [['unique', unique, prev.unique], ['tablets', tablets, prev.tablets], ...ALVA.map((t) => [t, alva[t], prev.alva[t] ?? []])])
    if (now.length < old.length / 2) throw new Error(`${k}: antes había ${old.length} y ahora ${now.length}.`)
  return out
}

/** Una fila por línea: así Git enseña qué precio ha cambiado. */
function write(d) {
  const list = (rows) => `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]`
  return `{\n"at": ${JSON.stringify(d.at)}, "time": ${JSON.stringify(d.time)}, "league": ${JSON.stringify(d.league)},\n"rates": ${JSON.stringify(d.rates)},\n"days": ${JSON.stringify(d.days)},\n"alva": {\n${Object.entries(d.alva).map(([k, r]) => `${JSON.stringify(k)}: ${list(r)}`).join(',\n')}\n},\n"tablets": ${list(d.tablets)},\n"unique": ${list(d.unique)}\n}\n`
}

/** ¿Toca otra foto? Con 3 horas y 50 minutos ya sí. GitHub se salta pasadas: se intenta a menudo, pero a poe.ninja se le pregunta lo mismo de siempre. `forzar`: lo ha pedido una persona. */
function toca(prev, ahora, forzar = false) {
  const de = Date.parse(`${prev?.at}T${prev?.time}:00Z`)
  return forzar || !Number.isFinite(de) || ahora.getTime() - de >= 230 * 60_000
}

/** ¿Dejo puesta la siguiente pasada? `cadena`: a esta la puso la anterior, así que tiene que haber esperado; si no esperó, daría vueltas sin parar. */
function sigue(pasadas, yo, cadena, ahora) {
  if (pasadas.some((p) => p.id !== yo && p.event === 'workflow_dispatch' && p.status !== 'completed')) return 'ya'
  const mia = pasadas.find((p) => p.id === yo)
  return !cadena || (mia && ahora.getTime() - Date.parse(mia.created_at) >= 60 * 60_000) ? 'pon' : 'para'
}

module.exports = { ALVA, MARKET, resumen, sigue, toca, write }
