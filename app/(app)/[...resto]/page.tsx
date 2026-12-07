import { redirect } from 'next/navigation'

// Una ruta desconocida vuelve a la agenda (S1).
export default function Page() {
  redirect('/')
}
