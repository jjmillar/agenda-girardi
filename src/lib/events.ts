// Aviso liviano entre pantallas cuando cambian datos (p. ej. el "+" crea una cita y la agenda recarga).
export type DataTopic = 'appointments' | 'clients' | 'services' | 'inventory' | 'staff' | 'catalog' | 'accounting' | 'refunds' | 'giftcards'

export const notifyChanged = (topic: DataTopic) => window.dispatchEvent(new CustomEvent('ag:changed', { detail: topic }))

export function onChanged(topic: DataTopic, fn: () => void) {
  const h = (e: Event) => { if ((e as CustomEvent).detail === topic) fn() }
  window.addEventListener('ag:changed', h)
  return () => window.removeEventListener('ag:changed', h)
}
