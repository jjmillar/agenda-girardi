import { useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import type { CreateKey } from '../auth/permissions'
import { CREATE_DIALOGS } from './createRegistry'
import { FloatingMenu } from './FloatingMenu'

export function Shell({ children, unread = 0 }: { children: ReactNode; unread?: number }) {
  const { role } = useAuth()
  const [creating, setCreating] = useState<CreateKey | null>(null)
  const Dialog = creating ? CREATE_DIALOGS[creating] : undefined

  return (
    <>
      {children}
      {role && <FloatingMenu role={role} onCreate={setCreating} unread={unread} />}
      {Dialog && <Dialog open onClose={() => setCreating(null)} />}
    </>
  )
}
