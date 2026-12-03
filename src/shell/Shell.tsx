import { useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import type { CreateKey } from '../auth/permissions'
import { CREATE_DIALOGS } from './createRegistry'
import { FloatingMenu } from './FloatingMenu'
import { useUnread } from './useUnread'

export function Shell({ children }: { children: ReactNode }) {
  const { role, can } = useAuth()
  const unread = useUnread(can('inbox'))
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
