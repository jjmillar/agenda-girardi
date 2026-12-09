import { useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import type { CreateKey } from '../auth/permissions'
import { CREATE_DIALOGS } from './dialogs'
import { FloatingMenu } from './FloatingMenu'
import { SideNav } from './SideNav'
import { useUnread } from './useUnread'

const SECTION_PATHS = ['/', '/clientes', '/contabilidad', '/devoluciones', '/servicios', '/inventario', '/inbox', '/ajustes']

export function Shell({ children }: { children: ReactNode }) {
  const { role, can } = useAuth()
  const unread = useUnread(can('inbox'))
  const [creating, setCreating] = useState<CreateKey | null>(null)
  const Dialog = creating ? CREATE_DIALOGS[creating] : undefined
  const router = useRouter()

  // Al entrar se precargan todas las secciones: el primer cambio de menú es tan rápido como los siguientes.
  // (Las que el rol no puede ver igual quedan protegidas: la página redirige y RLS no entrega datos.)
  useEffect(() => { for (const to of SECTION_PATHS) router.prefetch(to) }, [router])

  return (
    <>
      {children}
      {role && <SideNav role={role} onCreate={setCreating} unread={unread} />}
      {role && <FloatingMenu role={role} onCreate={setCreating} unread={unread} />}
      {Dialog && <Dialog open onClose={() => setCreating(null)} />}
    </>
  )
}
