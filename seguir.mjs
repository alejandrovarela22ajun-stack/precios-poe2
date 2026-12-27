// Deja puesta la siguiente pasada. El horario de GitHub se salta casi todas, así que cada una llama a la que sigue, que espera dos horas en el
// entorno «pausa» sin gastar máquina. Si la cadena se corta, la primera pasada del horario la vuelve a poner.
import resumenes from './resumen.cjs'
const { GITHUB_API_URL: api, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: yo, GITHUB_REF_NAME: rama, GITHUB_TOKEN: llave, CADENA } = process.env
const pide = async (que, body) => {
  const r = await fetch(`${api}/repos/${repo}/actions/${que}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { Authorization: `Bearer ${llave}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) })
  if (!r.ok) throw new Error(`GitHub contesta ${r.status} en ${que}`)
  return r
}
const { workflow_runs: pasadas } = await (await pide('workflows/precios.yml/runs?per_page=30')).json()
const que = resumenes.sigue(pasadas, Number(yo), CADENA === 'true', new Date())
if (que === 'pon') await pide('workflows/precios.yml/dispatches', { ref: rama, inputs: { cadena: 'true' } })
console.log({ pon: 'La siguiente queda puesta.', ya: 'Ya hay otra esperando.', para: '::warning::No esperé nada: falta la espera del entorno «pausa». Aquí se corta la cadena.' }[que])
