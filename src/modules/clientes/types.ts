export interface Client {
  id: string
  first_names: string
  last_name_p: string | null
  last_name_m: string | null
  rut: string | null
  birth_date?: string | null
  sex?: 'F' | 'M' | 'X' | null
  phone: string | null
  whatsapp?: string | null
  email: string | null
  address?: string | null
  comuna?: string | null
  city?: string | null
  occupation?: string | null
  prevision?: 'fonasa' | 'isapre' | 'particular' | 'otra' | null
  prevision_detail?: string | null
  emergency_name?: string | null
  emergency_phone?: string | null
  referral?: string | null
  instagram?: string | null
  notes?: string | null
  consent_data: boolean
  consent_photos: boolean
  consent_marketing: boolean
}

export const fullName = (c: Pick<Client, 'first_names' | 'last_name_p' | 'last_name_m'>) =>
  [c.first_names, c.last_name_p, c.last_name_m].filter(Boolean).join(' ')

export function age(birth?: string | null) {
  if (!birth) return null
  const b = new Date(birth + 'T12:00:00')
  const n = new Date()
  let a = n.getFullYear() - b.getFullYear()
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--
  return a
}

export const PREVISION: Record<string, string> = { fonasa: 'Fonasa', isapre: 'Isapre', particular: 'Particular', otra: 'Otra' }
