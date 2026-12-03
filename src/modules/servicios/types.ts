export interface Service {
  id: string; name: string; category: string | null; duration_min: number; price: number
  description: string | null; color: string | null; active: boolean
  service_items: { item_id: string; quantity: number }[]
}
export const COLORS = ['#2c56a3', '#41abe2', '#8e6bd8', '#d86b9a', '#e08a3c', '#2e7d51', '#c9a227', '#6b7a99']
