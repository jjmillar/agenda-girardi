export interface Item { id: string; name: string; sku: string | null; unit: string; cost: number; min_stock: number; active: boolean }
export interface StockRow { item_id: string; sede_id: string; quantity: number; low: boolean }
export interface Sede { id: string; name: string }
export const REASON: Record<string, string> = { compra: 'Compra', ajuste: 'Ajuste', consumo: 'Consumo en cita', traspaso: 'Traspaso' }
