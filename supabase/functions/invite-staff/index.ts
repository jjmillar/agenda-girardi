// Invitar a un usuario (solo CEO con MFA). Supabase envía el correo con el enlace a /bienvenida,
// donde la persona crea su contraseña y activa el código de 2 pasos.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, json } from '../_shared/cors.ts'

const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,189}\.[^@\s]{2,}$/

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Método no permitido' })

  const url = Deno.env.get('SUPABASE_URL')!
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: isCeo } = await user.rpc('is_ceo')
  const { data: who } = await user.auth.getUser()
  if (isCeo !== true || !who.user) return json(req, 403, { error: 'No autorizado' })

  let input: { email?: unknown; full_name?: unknown; role?: unknown }
  try { input = await req.json() } catch { return json(req, 400, { error: 'Solicitud inválida' }) }
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  const name = typeof input.full_name === 'string' ? input.full_name.trim() : ''
  const role = input.role
  if (!EMAIL.test(email)) return json(req, 400, { error: 'Correo inválido' })
  if (name.length < 1 || name.length > 120) return json(req, 400, { error: 'Nombre inválido' })
  if (role !== 'admin' && role !== 'nicole') return json(req, 400, { error: 'Rol inválido' })

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const appUrl = Deno.env.get('APP_URL') ?? 'https://agenda.esteticagirardi.com'
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${appUrl}/bienvenida` })
  if (error || !data.user) {
    return json(req, 409, { error: 'No se pudo invitar: puede que ese correo ya tenga cuenta.' })
  }
  const { error: regError } = await admin.rpc('register_invited_staff', {
    p_actor: who.user.id, p_user: data.user.id, p_name: name, p_role: role,
  })
  if (regError) {
    await admin.auth.admin.deleteUser(data.user.id)
    return json(req, 500, { error: 'No se pudo registrar al usuario' })
  }
  return json(req, 200, { ok: true })
})
