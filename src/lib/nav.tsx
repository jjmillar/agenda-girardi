'use client'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Redirección en el cliente (reemplaza la entrada del historial), para páginas que no corresponden al rol. */
export function Navigate({ to }: { to: string }) {
  const router = useRouter()
  useEffect(() => { router.replace(to) }, [router, to])
  return null
}
