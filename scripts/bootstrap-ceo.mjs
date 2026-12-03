// Crea (invita) al CEO en Supabase sin que su correo pase por el repo.
// Lee CEO_EMAIL y CEO_NAME de ~/.secrets/agenda-girardi.env. Nunca imprime el correo.
//   node scripts/bootstrap-ceo.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const REF = 'sfjrukybjpzzocyalgeg'
const URL = `https://${REF}.supabase.co`
const APP_URL = process.env.APP_URL ?? 'https://agenda.esteticagirardi.com'

const envFile = path.join(os.homedir(), '.secrets', 'agenda-girardi.env')
const env = Object.fromEntries(
  fs.readFileSync(envFile, 'utf8').split(/\r?\n/).filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
const email = env.CEO_EMAIL?.toLowerCase()
const name = env.CEO_NAME || 'CEO'
if (!email) throw new Error(`Falta CEO_EMAIL en ${envFile}`)

const keys = JSON.parse(execFileSync('npx', ['supabase', 'projects', 'api-keys', '--project-ref', REF, '-o', 'json'],
  { encoding: 'utf8', shell: process.platform === 'win32' }))
const service = keys.find((k) => k.name === 'service_role')?.api_key
if (!service) throw new Error('No se obtuvo la service key')
const h = { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' }

const inv = await fetch(`${URL}/auth/v1/invite?redirect_to=${encodeURIComponent(APP_URL + '/bienvenida')}`, {
  method: 'POST', headers: h, body: JSON.stringify({ email }),
})
const user = await inv.json()
if (!inv.ok || !user.id) throw new Error(`Invitación falló (${inv.status}): ${user.msg ?? user.error_description ?? 'sin detalle'}`)

const st = await fetch(`${URL}/rest/v1/staff`, {
  method: 'POST', headers: { ...h, Prefer: 'return=minimal' },
  body: JSON.stringify({ user_id: user.id, full_name: name, role: 'ceo' }),
})
if (!st.ok) throw new Error(`No se pudo crear el staff CEO (${st.status})`)
console.log('CEO invitado: revisa tu correo y abre el enlace para crear tu contraseña y el código de 2 pasos.')
