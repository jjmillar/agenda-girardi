import { Download, MessageCircle, Palette, ScrollText, Store, UserRound, Users } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { ROLE_LABEL } from '../../auth/permissions'
import { usePersisted } from '../../lib/persist'
import { useInstall } from '../../pwa/install'
import { Page } from '../../shell/Page'
import { CuentaSection } from './CuentaSection'
import { InstallSection } from './InstallSection'
import { MetaSection } from './MetaSection'
import { PoliticasSection } from './PoliticasSection'
import { Section } from './Section'
import { SedesSection } from './SedesSection'
import { ThemeSection } from './ThemeSection'
import { UsuariosSection } from './UsuariosSection'
import './ajustes.css'

/** S6/S7/S9/S11: todo en una página, en acordeón; cada rol ve solo lo suyo. */
export function Ajustes() {
  const { can, staff } = useAuth()
  const { installed } = useInstall()
  const hash = typeof window !== 'undefined' ? window.location.hash.slice(1) : ''
  const [open, setOpen] = usePersisted<string[]>('ajustes.open', installed ? [] : ['instalar'])
  const isOpen = (id: string) => open.includes(id) || hash === id
  const toggle = (id: string) => setOpen(isOpen(id) ? open.filter((x) => x !== id) : [...open, id])
  const props = (id: string) => ({ id, open: isOpen(id), onToggle: toggle })

  return (
    <Page title="Ajustes" sub={staff ? `${staff.full_name} · ${ROLE_LABEL[staff.role]}` : undefined}>
      <div className="accs">
        <Section {...props('instalar')} title="Instalar la app" sub={installed ? 'Instalada' : 'Android e iPhone'} icon={Download}><InstallSection /></Section>
        {can('manage.users') && <Section {...props('usuarios')} title="Usuarios" sub="Invitar, permisos y acceso" icon={Users}><UsuariosSection /></Section>}
        {can('manage.meta') && <Section {...props('meta')} title="Conexión con Meta" sub="WhatsApp, Instagram y Messenger" icon={MessageCircle}><MetaSection /></Section>}
        {can('manage.catalog') && <Section {...props('sedes')} title="Sedes y profesionales" icon={Store}><SedesSection /></Section>}
        <Section {...props('politicas')} title="Políticas de reserva" sub="Van en el correo de confirmación" icon={ScrollText}><PoliticasSection /></Section>
        <Section {...props('cuenta')} title="Mi cuenta" sub="Contraseña y sesión" icon={UserRound}><CuentaSection /></Section>
        <Section {...props('tema')} title="Tema" sub="Claro, oscuro o automático (como el teléfono)" icon={Palette}><ThemeSection /></Section>
      </div>
    </Page>
  )
}
